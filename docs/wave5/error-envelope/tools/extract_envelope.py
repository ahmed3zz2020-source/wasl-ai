#!/usr/bin/env python3
"""
w5-5 — the extractor of the error envelope of `server/api/server.ts`.

⭐ WHAT THIS TOOL DOES
  ① it reads the router of the server and builds the list of the routes
    (the method, the path, the line of the registration, the handler);
  ② it reads every handler and extracts EVERY answer it can build
    (the line, the status, the code, the message, the extra keys);
  ③ it reads the published contract (`docs/api/openapi.yaml`) and takes
    the canonical envelope from it (the `Error` schema) and the declared
    error codes of every route (the `x-wasl-error-codes`);
  ④ it compares the two and writes the machine readable table
    (`docs/wave5/error-envelope/error-envelope.json`).

⛔ The tool READS ONLY. It writes nothing inside the repository.
⛔ No database. No network. No server.

THE COMMANDS
  python3 tools/extract_envelope.py --repo /workspace/wasl-ai \
      --out docs/wave5/error-envelope/error-envelope.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys

# --------------------------------------------------------------- the source

CODE_FILE = os.path.join('server', 'api', 'server.ts')
SPEC_FILE = os.path.join('docs', 'api', 'openapi.yaml')

# ⭐⭐ The declared token of a code — the rule of the code itself
#   (`server/api/server.ts` · `isDeclaredToken`).
TOKEN_RE = re.compile(r'^[a-z][a-z0-9_]{2,63}$')

# ⭐⭐ The declared messages of a status — the map of the code itself
#   (`server/api/server.ts` · `CLIENT_MESSAGE_BY_STATUS`).
DECLARED_STATUS_MESSAGES = {
    400: 'invalid_request',
    401: 'unauthorized',
    403: 'forbidden',
    404: 'not_found',
    409: 'conflict',
    413: 'body_too_large',
    429: 'too_many_requests',
}

# ⭐⭐ The handler of the routes whose router frame holds more than one
#   answer — the frame of the execution of a deletion holds the answer
#   of the receipt (the fallback) beside the answer of the execution.
#   The override is written by hand and it is quoted in the report.
HANDLER_OVERRIDES = {
    ('POST', '/api/privacy/deletion/execute'): '#executeDeletion',
}


def sha256_of(path: str) -> str:
    with open(path, 'rb') as handle:
        return hashlib.sha256(handle.read()).hexdigest()


# ------------------------------------------------------- the small scanner


def mask_comments(text: str) -> str:
    """The text with the comments blanked (the length and the lines do not move)."""
    out = list(text)
    index = 0
    size = len(text)
    while index < size:
        char = text[index]
        if char in ('"', "'", '`'):
            quote = char
            index += 1
            while index < size:
                if text[index] == '\\':
                    index += 2
                    continue
                if text[index] == quote:
                    index += 1
                    break
                index += 1
            continue
        if char == '/' and index + 1 < size and text[index + 1] == '/':
            end = text.find('\n', index)
            end = size if end < 0 else end
            for position in range(index, end):
                out[position] = ' '
            index = end
            continue
        if char == '/' and index + 1 < size and text[index + 1] == '*':
            end = text.find('*/', index + 2)
            end = size if end < 0 else end + 2
            for position in range(index, end):
                if text[position] != '\n':
                    out[position] = ' '
            index = end
            continue
        index += 1
    return ''.join(out)


def brace_delta(text: str) -> int:
    """The number of braces the text opens minus the number it closes."""
    return text.count('{') - text.count('}')


def matching_brace(text: str, start: int) -> int:
    """The index of the `}` that closes the `{` at `start` (quotes aware)."""
    depth = 0
    index = start
    quote: str | None = None
    while index < len(text):
        char = text[index]
        if quote is not None:
            if char == '\\':
                index += 2
                continue
            if char == quote:
                quote = None
            index += 1
            continue
        if char in ('"', "'", '`'):
            quote = char
            index += 1
            continue
        if char == '{':
            depth += 1
        elif char == '}':
            depth -= 1
            if depth == 0:
                return index
        index += 1
    return -1


def enclosing_object(text: str, index: int) -> tuple[int, int] | None:
    """The object literal that holds the character at `index`."""
    position = index
    while position >= 0:
        position = text.rfind('{', 0, position)
        if position < 0:
            return None
        end = matching_brace(text, position)
        if end > index:
            return position, end
    return None


def split_entries(body: str) -> list[tuple[str, str]]:
    """Split the body of an object literal into its `key: value` entries."""
    entries: list[tuple[str, str]] = []
    depth = 0
    quote: str | None = None
    current = ''
    parts: list[str] = []
    index = 0
    while index < len(body):
        char = body[index]
        if quote is not None:
            current += char
            if char == '\\':
                if index + 1 < len(body):
                    current += body[index + 1]
                    index += 2
                    continue
            elif char == quote:
                quote = None
            index += 1
            continue
        if char in ('"', "'", '`'):
            quote = char
            current += char
            index += 1
            continue
        if char in '{[(':
            depth += 1
        elif char in '}])':
            depth -= 1
        if char == ',' and depth == 0:
            parts.append(current)
            current = ''
            index += 1
            continue
        current += char
        index += 1
    if current.strip():
        parts.append(current)
    for part in parts:
        text = part.strip()
        if not text:
            continue
        match = re.match(r'^([A-Za-z_$][\w$]*)\s*:\s*(.*)$', text, re.DOTALL)
        if match:
            entries.append((match.group(1), match.group(2).strip()))
            continue
        shorthand = re.match(r'^([A-Za-z_$][\w$]*)$', text)
        if shorthand:
            # ⭐ The shorthand of an object literal (`{ code }`) is `code: code`.
            entries.append((shorthand.group(1), shorthand.group(1)))
            continue
        entries.append(('__spread__', text))
    return entries


def method_body(text: str, pattern: str) -> tuple[str, int]:
    """The body of the method whose signature matches the pattern."""
    match = re.search(pattern, text)
    if match is None:
        raise ValueError(f'the method {pattern} was not found')
    brace = text.find('{', match.end())
    if brace < 0:
        raise ValueError(f'the method {pattern} has no body')
    end = matching_brace(text, brace)
    start_line = text[: match.start()].count('\n') + 1
    return text[brace + 1 : end], start_line


# ------------------------------------------------------------ the router


def ui_file_paths(text: str) -> list[str]:
    """The paths of the allow list of the console (the `UI_FILES` map)."""
    block = re.search(r'const UI_FILES[^=]*=\s*Object\.freeze\(\{(.*?)\n\}\);', text, re.DOTALL)
    if block is None:
        return []
    return re.findall(r"'([^']+)':\s*\{\s*file:", block.group(1))


def handler_calls(chunk: str) -> list[dict]:
    """Every call of a private method of the frame (and if it is returned)."""
    calls: list[dict] = []
    for match in re.finditer(r'this\.#([A-Za-z0-9_]+)\s*\(', chunk):
        boundary = max(
            chunk.rfind(';', 0, match.start()),
            chunk.rfind('{', 0, match.start()),
            chunk.rfind('}', 0, match.start()),
        )
        statement = chunk[boundary : match.start()]
        calls.append({'name': match.group(1), 'returned': 'return' in statement})
    return calls


def parse_router(text: str) -> tuple[list[dict], list[dict], str, int]:
    """Every route the router registers (method, path, line, handler)."""
    body, start_line = method_body(text, r'async\s+#route\s*\(')
    body_lines = body.split('\n')
    frames: list[dict] = []
    stack: list[dict] = []
    depth = 0
    for index, raw in enumerate(body_lines):
        stripped = raw.strip()
        frame: dict | None = None
        condition = re.match(r'^if\s*\((.*)\)\s*\{$', stripped)
        if condition:
            frame = {
                'line': start_line + index,
                'condition': condition.group(1),
                'body_start': index + 1,
                'body_end': index + 1,
                'depth_before': depth,
                'parent': stack[-1] if stack else None,
            }
            stack.append(frame)
            frames.append(frame)
        depth += brace_delta(raw)
        if frame is not None:
            frame['body_start'] = index + 1
        while stack and stack[-1]['depth_before'] >= depth:
            stack.pop()['body_end'] = index

    ui_paths = ui_file_paths(text)
    routes: list[dict] = []
    seen: set[tuple[str, str]] = set()
    # ⭐ The character offset of every line of the body (the frames are
    #   counted in lines, the answers are counted in characters).
    offsets = [0]
    for line in body_lines:
        offsets.append(offsets[-1] + len(line) + 1)
    for frame in frames:
        frame['start_offset'] = offsets[frame['body_start']]
        frame['end_offset'] = offsets[min(frame['body_end'] + 1, len(body_lines))]
    for frame in frames:
        condition = frame['condition']
        method_match = re.search(r"method\s*===\s*'([A-Z]+)'", condition)
        if method_match is None:
            continue
        method = method_match.group(1)
        chunk = '\n'.join(body_lines[frame['body_start'] : frame['body_end'] + 1])
        calls = handler_calls(chunk)
        returned = [call['name'] for call in calls if call['returned']]
        handler = returned[-1] if returned else (calls[-1]['name'] if calls else None)
        if 'UI_FILES[path]' in condition:
            paths = list(ui_paths)
        else:
            paths = build_paths(frame, body_lines)
        for path in paths:
            key = (method, path)
            if key in seen:
                continue
            seen.add(key)
            routes.append(
                {
                    'method': method,
                    'path': path,
                    'route_line': frame['line'],
                    'handler': handler,
                    'frame_line': frame['line'],
                }
            )
    routes.sort(key=lambda item: (item['path'], item['method']))
    return routes, frames, body, start_line


def build_paths(frame: dict, body_lines: list[str]) -> list[str]:
    """The paths a frame of the router registers (the chain of the parents)."""
    chain: list[dict] = []
    cursor: dict | None = frame
    while cursor is not None:
        chain.insert(0, cursor)
        cursor = cursor['parent']
    segments: dict[int, str] = {}
    params: set[int] = set()
    length: int | None = None
    for item in chain:
        condition = item['condition']
        for index, value in re.findall(r"segments\[(\d+)\]\s*===\s*'([^']+)'", condition):
            segments[int(index)] = value
        for index in re.findall(r'segments\[(\d+)\](?!\s*===)', condition):
            params.add(int(index))
        found = re.search(r'segments\.length\s*===\s*(\d+)', condition)
        if found is not None:
            length = max(length or 0, int(found.group(1)))
    literal_paths = re.findall(r"path\s*===\s*'([^']+)'", frame['condition'])
    if literal_paths and not segments:
        return [normalize_path(item) for item in literal_paths]
    max_index = max(list(segments.keys()) + list(params) + [-1])
    total = length if length is not None else max_index + 1
    parts = ['/api']
    for index in range(1, total):
        if index in segments:
            parts.append('/' + segments[index])
            continue
        if index not in params:
            return []
        name = 'param'
        for item in reversed(chain):
            chunk = '\n'.join(body_lines[item['body_start'] : item['body_end'] + 1])
            found = re.search(
                r'const\s+([A-Za-z0-9_]+)\s*=\s*decodeURIComponent\(segments\[' + str(index) + r'\]\)',
                chunk,
            )
            if found:
                name = found.group(1)
                break
        parts.append('/{' + name + '}')
    return [normalize_path(''.join(parts))]


def normalize_path(path: str) -> str:
    if len(path) > 1:
        path = path.rstrip('/')
    return path or '/'


# ---------------------------------------------------------- the handlers


def handler_ranges(text: str) -> dict[str, tuple[int, int, str]]:
    """The line range of every private method of the class."""
    ranges: dict[str, tuple[int, int, str]] = {}
    for match in re.finditer(r'\n  (?:async\s+)?#([A-Za-z0-9_]+)\s*\(', text):
        name = match.group(1)
        brace = text.find('{', match.end())
        if brace < 0:
            continue
        end = matching_brace(text, brace)
        if end < 0:
            continue
        start_line = text[: match.start()].count('\n') + 1
        ranges[name] = (start_line, text[:end].count('\n') + 1, text[brace + 1 : end])
    return ranges


def classify_value(value: str) -> dict:
    """The kind of a value of an error answer (a token, a text, a mirror)."""
    text = value.strip()
    if text.startswith("'") and text.endswith("'") and len(text) >= 2:
        literal = text[1:-1]
        return {'kind': 'literal', 'value': literal, 'token': bool(TOKEN_RE.match(literal))}
    if text.startswith('`') and text.endswith('`'):
        literal = text[1:-1]
        return {'kind': 'template', 'value': literal, 'token': bool(TOKEN_RE.match(literal))}
    if text in ('code', 'decision.code', 'assign.code', 'base.code', 'error.code'):
        return {'kind': 'dynamic_code', 'value': text, 'token': False}
    if text in ('decision.reason', 'assign.reason', 'base.reason', 'error.message'):
        return {'kind': 'dynamic_reason', 'value': text, 'token': False}
    if text in ('path', 'ref', 'customerId', 'conversationRef'):
        return {'kind': 'client_value', 'value': text, 'token': False}
    if text.startswith('clientMessageOf'):
        return {'kind': 'declared_helper', 'value': text, 'token': False}
    if text.startswith('clientCodeOf'):
        return {'kind': 'declared_helper', 'value': text, 'token': False}
    return {'kind': 'expression', 'value': text, 'token': False}


def build_error_site(line: int, literal: str, status_raw: str) -> dict:
    """The description of an error answer from its object literal."""
    entries = split_entries(literal[1:-1])
    body_entry = next((value for key, value in entries if key == 'body'), None)
    if body_entry is not None and body_entry.strip().startswith('{'):
        # ⭐ The literal is the answer (`{ status, body }`) ⇒ the envelope
        #   is the body of the answer.
        entries = split_entries(body_entry.strip()[1:-1])
    top_keys = [key for key, _ in entries if key != '__spread__']
    error_entry = next((value for key, value in entries if key == 'error'), None)
    error_keys: list[str] = []
    code_value = ''
    message_value = ''
    if error_entry is not None:
        inner = error_entry.strip()
        if inner.startswith('{'):
            inner = inner[1:-1]
        for key, value in split_entries(inner):
            error_keys.append(key)
            if key == 'code':
                code_value = value
            if key == 'message':
                message_value = value
    clean = status_raw.strip()
    return {
        'line': line,
        'status_raw': clean,
        'status': int(clean) if clean.isdigit() else None,
        'top_keys': top_keys,
        'error_keys': error_keys,
        'extra_top_keys': [key for key in top_keys if key not in ('ok', 'error')],
        'extra_error_keys': [key for key in error_keys if key not in ('code', 'message')],
        'code': classify_value(code_value),
        'message': classify_value(message_value),
    }


def read_expression(text: str, start: int) -> tuple[str, int]:
    """The expression that starts at `start` (it ends at the `;` of depth 0)."""
    depth = 0
    index = start
    quote: str | None = None
    while index < len(text):
        char = text[index]
        if quote is not None:
            if char == '\\':
                index += 2
                continue
            if char == quote:
                quote = None
            index += 1
            continue
        if char in ('"', "'", '`'):
            quote = char
            index += 1
            continue
        if char in '{[(':
            depth += 1
        elif char in '}])':
            depth -= 1
        elif char == ';' and depth == 0:
            break
        index += 1
    return text[start:index], index


def resolve_status(body: str, index: int, status_value: str) -> dict:
    """The status of an answer (the number, or the expression that holds it)."""
    value = status_value.strip()
    if not re.match(r'^[A-Za-z_$][\w$]*$', value):
        return {'expr': value, 'statuses': [int(value)] if value.isdigit() else []}
    pattern = re.compile(r'\b(?:const|let)\s+' + re.escape(value) + r'\s*=\s*')
    matches = list(pattern.finditer(body[:index]))
    if not matches:
        return {'expr': value, 'statuses': []}
    expression, _ = read_expression(body, matches[-1].end())
    numbers = [int(item) for item in re.findall(r'(?<!\d)(\d{3})(?!\d)', expression)]
    return {'expr': expression.strip(), 'statuses': sorted(set(numbers))}


def status_map(expression: str) -> dict:
    """The map of a ternary chain (`code === 'x' ? 404 : ...`)."""
    mapping: dict[str, int] = {}
    for match in re.finditer(r"code\s*===\s*'([a-z0-9_]+)'", expression):
        tail = expression[match.end() :]
        found = re.search(r'\?\s*(\d{3})', tail)
        if found:
            mapping[match.group(1)] = int(found.group(1))
    return mapping


def thrown_codes(body: str) -> list[dict]:
    """The codes a handler throws itself (the refusals of the product)."""
    codes: list[dict] = []
    for match in re.finditer(r"throw new Error\('([a-z0-9_]+)'\)", body):
        codes.append({'kind': 'literal', 'code': match.group(1)})
    for match in re.finditer(r'throw new Error\(`([a-z0-9_]+)\$\{', body):
        codes.append({'kind': 'template', 'prefix': match.group(1)})
    # ⭐ `persistBundle` refuses a message that exists already ⇒ the code
    #   'message_conflict' (the class of the repository).
    if 'persistBundle(' in body:
        codes.append({'kind': 'literal', 'code': 'message_conflict'})
    return codes


def core_append_outcomes(repo: str) -> list[str]:
    """The outcomes of the append of the core (the statuses of the store)."""
    path = os.path.join(repo, 'src', 'core', 'store.ts')
    if not os.path.exists(path):
        return []
    with open(path, encoding='utf-8') as handle:
        text = handle.read()
    union = re.search(r'AppendOutcome\s*=\s*(.*?);\s*\n', text, re.DOTALL)
    if union is None:
        return []
    return re.findall(r"status:\s*'([a-z]+)'", union.group(1))


def return_sites(body: str, offset_line: int) -> list[dict]:
    """Every answer a body builds (`return { status, body }`)."""
    sites: list[dict] = []
    for match in re.finditer(r'\breturn\s*\{', body):
        brace = body.find('{', match.start())
        end = matching_brace(body, brace)
        if end < 0:
            continue
        literal = body[brace : end + 1]
        entries = split_entries(literal[1:-1])
        status_value = ''
        body_value = ''
        for key, value in entries:
            if key == 'status':
                status_value = value
            if key == 'body':
                body_value = value
        line = offset_line + body[: match.start()].count('\n')
        is_error = 'ok: false' in body_value or 'ok:false' in body_value
        is_success = ('ok: true' in body_value or 'ok:true' in body_value) and not is_error
        status_number = int(status_value.strip()) if status_value.strip().isdigit() else None
        site: dict = {
            'index': match.start(),
            'line': line,
            'status_raw': status_value.strip(),
            'status': int(status_value.strip()) if status_value.strip().isdigit() else None,
            'kind': 'error'
            if is_error
            else (
                'success'
                if is_success
                else (
                    'success'
                    if status_number is not None and 200 <= status_number < 300
                    else ('error_unwrapped' if status_number is not None else 'other')
                )
            ),
            'body_raw': body_value.strip()[:120],
        }
        if is_error:
            site.update(build_error_site(line, literal, status_value))
            resolved = resolve_status(body, match.start(), status_value)
            site['status_expr'] = resolved['expr']
            site['statuses'] = resolved['statuses']
            site['status_map'] = status_map(resolved['expr'])
        sites.append(site)
    return sites


def error_sites_in(body: str, offset_line: int) -> list[dict]:
    """Every error answer a body builds (the ones that are not returned)."""
    sites: list[dict] = []
    for match in re.finditer(r'ok\s*:\s*false', body):
        found = enclosing_object(body, match.start())
        if found is None:
            continue
        start, end = found
        literal = body[start : end + 1]
        status_matches = list(re.finditer(r'status\s*:\s*([^,}\n]+)', body[:start]))
        status_raw = status_matches[-1].group(1) if status_matches else ''
        site = build_error_site(offset_line + body[: match.start()].count('\n'), literal, status_raw)
        site['index'] = match.start()
        sites.append(site)
    return sites


# ------------------------------------------------------------- the spec


def read_spec_error_codes(spec_text: str) -> dict[str, list[str]]:
    """The `x-wasl-error-codes` of every path of the spec."""
    codes: dict[str, list[str]] = {}
    current_path: str | None = None
    in_codes = False
    for raw in spec_text.split('\n'):
        stripped = raw.strip()
        if stripped.startswith('"') and stripped.endswith('":') and raw.startswith('  "'):
            current_path = stripped[1:-2]
            in_codes = False
            continue
        if stripped.startswith('x-wasl-error-codes:'):
            in_codes = True
            rest = stripped[len('x-wasl-error-codes:') :].strip()
            if rest == '[]':
                codes[current_path or ''] = []
                in_codes = False
            continue
        if in_codes:
            if stripped.startswith('- '):
                codes.setdefault(current_path or '', []).append(stripped[2:].strip().strip("'\""))
                continue
            in_codes = False
    return codes


def read_spec_error_schema(spec_text: str) -> dict:
    """The `Error` schema of the spec (the canonical envelope)."""
    lines = spec_text.split('\n')
    for index, raw in enumerate(lines):
        if re.match(r'^\s{4}Error:\s*$', raw):
            block: list[str] = []
            for follow in lines[index + 1 :]:
                if follow.strip() and not follow.startswith('     '):
                    break
                block.append(follow)
            text = '\n'.join(block)
            required = re.findall(r'required:\s*\[([^\]]*)\]', text)
            return {
                'line': index + 1,
                'required': [item.strip() for item in required[0].split(',')] if required else [],
                'error_required': [
                    [item.strip() for item in group.split(',')] for group in required[1:]
                ],
            }
    return {}


# ------------------------------------------------------------- the report


def build_table(repo: str) -> dict:
    code_path = os.path.join(repo, CODE_FILE)
    spec_path = os.path.join(repo, SPEC_FILE)
    with open(code_path, encoding='utf-8') as handle:
        raw_text = handle.read()
    with open(spec_path, encoding='utf-8') as handle:
        spec_text = handle.read()
    code_text = mask_comments(raw_text)

    routes, frames, router_body, router_line = parse_router(code_text)
    ranges = handler_ranges(code_text)
    spec_codes = read_spec_error_codes(spec_text)
    schema = read_spec_error_schema(spec_text)

    # ⭐ The answers that the router builds INLINE (the session routes and
    #   the console index) — they belong to the innermost frame.
    router_sites = return_sites(router_body, router_line)
    frame_answers: dict[int, list[dict]] = {}
    for frame in frames:
        children = [item for item in frames if item['parent'] is frame]
        own = []
        for site in router_sites:
            if not (frame['start_offset'] <= site['index'] <= frame['end_offset']):
                continue
            if any(child['start_offset'] <= site['index'] <= child['end_offset'] for child in children):
                continue
            own.append(site)
        frame_answers[id(frame)] = own

    # ⭐ The fallback of the router (the answer of a path that matches no route).
    route_lines = {route['frame_line'] for route in routes}
    fallback_sites = [
        site
        for site in router_sites
        if not any(
            frame['start_offset'] <= site['index'] <= frame['end_offset']
            and frame['line'] in route_lines
            for frame in frames
        )
    ]

    # ⭐ The fallback of the dispatch (the catch of the router).
    dispatch_body, dispatch_line = method_body(code_text, r'async\s+#dispatch\s*\(')
    dispatch_sites = error_sites_in(dispatch_body, dispatch_line)

    rows: list[dict] = []
    for route in routes:
        handler = HANDLER_OVERRIDES.get((route['method'], route['path']))
        if handler is None:
            handler = route['handler']
        handler_name = handler[1:] if handler and handler.startswith('#') else handler
        sites: list[dict] = []
        if handler_name and handler_name in ranges:
            start, end, body = ranges[handler_name]
            sites = return_sites(body, start)
        inline = []
        for frame in frames:
            if frame['line'] == route['frame_line']:
                inline = frame_answers[id(frame)]
        all_sites = sites + [item for item in inline if item not in sites]
        errors = [item for item in all_sites if item['kind'] == 'error']
        successes = [item for item in all_sites if item['kind'] == 'success']
        status_list = sorted({item['status'] for item in successes if item['status']})
        status_exprs = sorted({item['status_raw'] for item in successes if item['status_raw']})
        rows.append(
            {
                'method': route['method'],
                'path': route['path'],
                'route_line': route['route_line'],
                'handler': f'#{handler_name}' if handler_name else None,
                'success_status': status_list[0] if len(status_list) == 1 else status_list,
                'success_status_expr': status_exprs,
                'error_sites': errors,
                'declared_codes_spec': spec_codes.get(route['path'], []),
            }
        )
    return {
        'code_sha256': sha256_of(code_path),
        'spec_sha256': sha256_of(spec_path),
        'routes': rows,
        'router_fallback': fallback_sites,
        'dispatch_sites': dispatch_sites,
        'spec_schema': schema,
        'route_count': len(routes),
        'frames': [
            {'line': frame['line'], 'condition': frame['condition']} for frame in frames
        ],
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--repo', default='/workspace/wasl-ai')
    parser.add_argument('--out', default='')
    parser.add_argument('--summary', action='store_true')
    args = parser.parse_args()

    table = build_table(args.repo)
    if args.out and not args.summary:
        with open(args.out, 'w', encoding='utf-8') as handle:
            json.dump(table, handle, ensure_ascii=False, indent=2)
            handle.write('\n')
        print(f'written: {args.out}')
        return 0
    print(json.dumps(table, ensure_ascii=False, indent=2))
    return 0


if __name__ == '__main__':
    sys.exit(main())
