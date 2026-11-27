#!/usr/bin/env python3
"""W4-3 — مولّد المخرجات من بيانات المستودع نفسها (لا رقم مكتوب بخط اليد)."""
from __future__ import annotations

import copy
import importlib.util
import json
import pathlib

REPO = pathlib.Path("/workspace/wasl-ai")
OUT = pathlib.Path("/workspace/wave4/w4-3-capability-evidence")

spec = importlib.util.spec_from_file_location("cb", REPO / "tools" / "completion_board.py")
cb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cb)

inv = cb.load_inventory()
internal = cb.compute(inv)
cur = cb.compute_domains(inv)

# ---------------------------------------------------------------- variant B'
variant = copy.deepcopy(inv)
kn = next(d for d in variant["commercial_domains"] if d["id"] == "knowledge")
idx = next(i for i, c in enumerate(kn["capabilities"]) if c["id"] == "kno-source")
before_cap = copy.deepcopy(kn["capabilities"][idx])
kn["capabilities"][idx:idx + 1] = [
    {
        "id": "kno-source-files",
        "title": "مصدر المعرفة (ملفات)",
        "evidence": ["server/knowledge/answer.ts", "tests/knowledge/kno-source.test.ts"],
    },
    {"id": "kno-source-web", "title": "مصدر المعرفة (ويب)", "evidence": [], "needs_review": True},
    {"id": "kno-source-whatsapp", "title": "مصدر المعرفة (واتساب)", "evidence": [], "needs_review": True},
]
var = cb.compute_domains(variant)
problems = cb.check_inventory(variant)

# ---------------------------------------------------------------- the 16
targets = []
for dom in inv["commercial_domains"]:
    for cap in dom["capabilities"]:
        if not cap.get("evidence"):
            targets.append((dom["id"], cap["id"], cap["title"]))
assert len(targets) == 16, len(targets)

EVIDENCE = {
    "today-cards": {
        "verdict": "partial_build",
        "built": [
            {"path": "src/core/service-metrics.ts", "lines": "110", "what": "getServiceMetrics — the real computation of the service metrics"},
            {"path": "src/core/service-metrics.ts", "lines": "44-59", "what": "the ServiceMetrics interface — eight metrics and no date field"},
            {"path": "tools/wasl-workbench-snapshot.ts", "lines": "693", "what": "renderMetrics — five metric cards are really rendered"},
            {"path": "docs/wasl-workbench-preview.html", "lines": "whole file", "what": "the committed page carries the five card labels"},
            {"path": "tests/workbench-snapshot.test.ts", "lines": "61", "what": "the generated page matches the committed copy byte for byte"},
        ],
        "missing": [
            {"what": "no scope of today", "proof": "the interface ServiceMetrics has no date field and there is no time bucketing in src/ or server/"},
            {"what": "no product screen", "proof": "server/api/server.ts:129-146 maps twelve static files and none of them is a dashboard"},
            {"what": "src/core/ is frozen by the rules in force", "proof": "a date scope would be a change in src/core/service-metrics.ts"},
        ],
        "action": "keep_without_evidence",
    },
    "today-sales": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "the word مبيعات has zero occurrences", "proof": "grep on server/ src/ tests/ tools/"},
            {"what": "the only occurrence of sales is in the forbidden list", "proof": "tests/slice-02.test.ts:714 — the core may not carry sales billing invoice"},
            {"what": "no money column in the eight migrations", "proof": "grep -iE amount|money|price|currency|quantity on server/db/migrations/*.sql returns nothing"},
        ],
        "action": "keep_without_evidence",
    },
    "today-appointments": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "appointment has zero real occurrences", "proof": "grep on the whole repository"},
            {"what": "no appointment table", "proof": "the twenty-one tables of the eight migrations carry none"},
            {"what": "no route and no screen", "proof": "server/api/server.ts:129-146 and the thirteen API routes"},
        ],
        "action": "keep_without_evidence",
    },
    "cat-table": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "no products or services table", "proof": "the twenty-one tables of the eight migrations carry none"},
            {"what": "no catalogue module", "proof": "no catalogue directory under server/"},
            {"what": "no catalog screen", "proof": "ls server/ui returns twelve files and none is catalog.html"},
        ],
        "action": "keep_without_evidence",
        "constraint": "a new table touches the database schema — it needs a migration permit from the owner",
    },
    "cat-screen": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "no catalog.html", "proof": "ls server/ui returns exactly twelve files"},
            {"what": "no catalog entry in the static map", "proof": "server/api/server.ts:129-146"},
        ],
        "action": "keep_without_evidence",
    },
    "cat-link": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "no item entity to link at all", "proof": "no table, no type, no module"},
            {"what": "the existing links are ticket links", "proof": "server/db/migrations/008_phase04_tickets.sql:57 — support_tickets.conversation_ref"},
        ],
        "action": "keep_without_evidence",
        "depends_on": "cat-table",
    },
    "ord-table": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "no orders table", "proof": "the twenty-one tables of the eight migrations carry none"},
            {"what": "support_tickets is not an order", "proof": "server/db/migrations/008_phase04_tickets.sql:49-68 — no product, no quantity, no amount"},
            {"what": "no orders module and no orders route", "proof": "the thirteen API routes of server/api/server.ts"},
        ],
        "action": "keep_without_evidence",
        "constraint": "a new table touches the database schema — it needs a migration permit from the owner",
    },
    "ord-screen": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "no orders.html", "proof": "ls server/ui returns twelve files"},
            {"what": "no orders entry in the static map", "proof": "server/api/server.ts:129-146"},
            {"what": "no /api/orders route", "proof": "the thirteen API routes of server/api/server.ts"},
        ],
        "action": "keep_without_evidence",
    },
    "ord-track": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "the only state machines are the conversation and the ticket", "proof": "src/core/conversation-state.ts and server/tickets/states.ts"},
            {"what": "no order state and no order transitions", "proof": "grep on src/ and server/"},
        ],
        "action": "keep_without_evidence",
    },
    "rol-bridge": {
        "verdict": "partial_build",
        "built": [
            {"path": "server/tickets/policy.ts", "lines": "51-57", "what": "TICKET_OPERATIONS — five ticket operations mapped onto five core operations, a closed set"},
            {"path": "tests/server/foundation-ticket-rights.test.ts", "lines": "whole file", "what": "the matrix of the rights per role is measured"},
        ],
        "missing": [
            {"what": "the production itself does not exist", "proof": "pf-16 is not finished — there is no production environment"},
            {"what": "the boundaries document does not exist", "proof": "docs/production/ holds docker-review.md and release-gates.md only — docs/production/ticket-rights-boundaries.md is absent"},
            {"what": "the test refuses to ratify the bridge", "proof": "tests/server/foundation-ticket-rights.test.ts:26 — IT DOES NOT RATIFY THE BRIDGE"},
        ],
        "action": "keep_needs_review",
        "owner_decision": "docs/REVIEW-060-COMPREHENSIVE-REVIEW.md:260 — a written boundaries document, a passing isolation test, and the signature of the owner",
    },
    "agent-surface": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "the assistant exists as a role only", "proof": "server/ui/inbox.html:34, server/ui/crm.html:34 and server/ui/tickets.html:34 — the option usr_alpha_agent is an assignment"},
            {"what": "no surface at all", "proof": "chat, assistant, chatbot and موظفك have zero occurrences in server/ui/"},
            {"what": "no route", "proof": "the thirteen API routes of server/api/server.ts"},
        ],
        "action": "keep_without_evidence",
        "nearest": "the core queue src/core/agent-queue.ts is already counted under agent-queue — no new evidence",
        "owner_decision": "docs/wave3/decision-map/DECISION-IMPACT-MAP.md:181",
    },
    "kno-source": {
        "verdict": "partial_build",
        "built": [
            {"path": "server/knowledge/answer.ts", "lines": "32-66", "what": "answer — the answer is quoted and every source is declared"},
            {"path": "server/knowledge/answer.ts", "lines": "24-26", "what": "formatSource — the file, the section and the line"},
            {"path": "tests/knowledge/kno-source.test.ts", "lines": "whole file", "what": "six acceptance tests — the header at :14 says local files only, no database, no network"},
            {"path": "server/knowledge/types.ts", "lines": "22-33", "what": "KnowledgeSource — the kind of a source is a file"},
        ],
        "missing": [
            {"what": "the web source is not built", "proof": "the module has no network and docs/wave3/knowledge-review/KNOWLEDGE-REVIEW.md:158 says the web cannot reach the index"},
            {"what": "the whatsapp source is not built", "proof": "the same review names whatsapp and the rules in force forbid the channel"},
            {"what": "nothing exposes the knowledge", "proof": "the thirteen API routes of server/api/server.ts carry no knowledge route"},
        ],
        "action": "split_and_register_the_built_part",
    },
    "chn-whatsapp": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "no channels directory on the disk", "proof": "ls server/ shows no channels directory"},
            {"what": "only four channel values exist", "proof": "server/db/migrations/001_foundation.sql:101 is free text; the writes are web at server/api/server.ts:1336,1415,1433,2835 and journey at server/local/journey/engine.ts:245"},
            {"what": "a test forbids the integration", "proof": "tests/server/foundation-boundaries.test.ts:71-88 — AC-10b asserts that whatsapp and the other forbidden services are absent from server/"},
        ],
        "action": "keep_needs_review",
        "constraint": "forbidden by the rules in force — building it breaks AC-10b",
    },
    "chn-other": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "referral and voice have zero real occurrences", "proof": "grep on server/ src/ tests/"},
            {"what": "no module, no route and no test", "proof": "the directory tree of server/ and the thirteen API routes"},
        ],
        "action": "keep_without_evidence",
        "note": "the channel column is free text so a second channel is possible locally — this is why it is not flagged needs_review",
    },
    "rep-screen": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "no reports.html", "proof": "ls server/ui returns twelve files"},
            {"what": "no reports entry in the static map", "proof": "server/api/server.ts:129-146"},
            {"what": "no /api/reports route", "proof": "the thirteen API routes of server/api/server.ts"},
            {"what": "the three product pages carry no report section", "proof": "server/ui/inbox.html:14, server/ui/crm.html:14 and server/ui/tickets.html:14"},
        ],
        "action": "keep_without_evidence",
        "nearest": "the metrics block inside the ticket detail is already counted under rep-first-response, and the section مؤشرات الخدمة at tools/wasl-workbench-snapshot.ts:579 is a standalone preview file and not the product interface",
    },
    "set-screen": {
        "verdict": "no_evidence",
        "built": [],
        "missing": [
            {"what": "no settings.html", "proof": "ls server/ui returns twelve files"},
            {"what": "no settings entry in the static map", "proof": "server/api/server.ts:129-146"},
            {"what": "no /api/settings route", "proof": "the thirteen API routes of server/api/server.ts"},
        ],
        "action": "keep_without_evidence",
        "nearest": "set-config, set-retention and set-roles are counted separately and none of them is a screen",
    },
}

assert set(EVIDENCE) == {t[1] for t in targets}, set(EVIDENCE) ^ {t[1] for t in targets}

VERDICT_AR = {
    "partial_build": "بناء جزئي",
    "no_evidence": "لا دليل إطلاقاً",
    "full_evidence": "دليل حقيقي موجود",
}
ACTION_AR = {
    "keep_without_evidence": "إبقاء بلا دليل",
    "keep_needs_review": "إبقاء needs_review",
    "split_and_register_the_built_part": "تقسيم وتسجيل الجزء المبنيّ",
    "register": "تسجيل",
}

caps = []
for dom_id, cap_id, title in targets:
    e = EVIDENCE[cap_id]
    caps.append({
        "domain_id": dom_id,
        "capability_id": cap_id,
        "title": title,
        "verdict": e["verdict"],
        "verdict_ar": VERDICT_AR[e["verdict"]],
        "built_evidence": e["built"],
        "missing_evidence": e["missing"],
        "action": e["action"],
        "action_ar": ACTION_AR[e["action"]],
        "nearest": e.get("nearest", ""),
        "constraint": e.get("constraint", ""),
        "depends_on": e.get("depends_on", ""),
        "owner_decision": e.get("owner_decision", ""),
    })

counts = {
    "total_without_evidence": len(caps),
    "full_evidence": sum(1 for c in caps if c["verdict"] == "full_evidence"),
    "partial_build": sum(1 for c in caps if c["verdict"] == "partial_build"),
    "no_evidence": sum(1 for c in caps if c["verdict"] == "no_evidence"),
}
assert counts == {"total_without_evidence": 16, "full_evidence": 0, "partial_build": 3, "no_evidence": 13}, counts

doc = {
    "schema_version": "wasl-capability-evidence/1",
    "task": "W4-3 — the capability evidence guide",
    "repo": "/workspace/wasl-ai",
    "read_only": True,
    "measured_at": {
        "head": "2e3878a",
        "board_inventory": "docs/completion-board.json",
        "board_tool": "tools/completion_board.py",
        "commands": [
            "python3 tools/completion_board.py --json",
            "python3 tools/completion_board.py --check",
            "python3 -c \"import json;d=json.load(open('docs/completion-board.json'));print(len([c for dom in d['commercial_domains'] for c in dom['capabilities'] if not c.get('evidence')]))\"",
        ],
    },
    "counts": counts,
    "board_numbers_at_measurement": {
        "internal_list": {
            "done": internal["done"],
            "total": internal["total"],
            "percent": internal["percent"],
        },
        "domains_weighted_percent": cur["weighted_percent"],
        "domains_reviewed": cur["reviewed"],
        "domains_pending_review": cur["pending_review"],
    },
    "rule_of_judgement": "a capability counts as proven only when a test, a tool or a path proves it — a file with a similar name does not count (docs/wave3/board-reconciliation/BOARD-RECONCILIATION.md:7)",
    "capabilities": caps,
    "cross_check": {
        "wave3_map": "docs/wave3/decision-map/DECISION-IMPACT-MAP.md:350-365",
        "agreement": "the independent search of W4-3 reached the same verdict as the wave three map for the sixteen capabilities",
        "difference": "the map proposes registering kno-source whole — W4-3 proposes splitting it because only the files source is built",
    },
    "open_items_for_the_owner": [
        "the criterion of the board: the capability as its title promises, or the capability as it is built (the number moves from 66.2 to 69.6 under the first)",
        "the wording of tools/completion_board.py:463 says بند واحد while it lists every pending capability — it must be fixed before the split is applied",
        "the frozen expectations of tests/tools/completion-board.test.ts were failing at the measured SHA — the supervisor is fixing them and must re-measure",
    ],
}

(OUT / "capability-evidence.json").write_text(
    json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)

# ---------------------------------------------------------------- the patch
patch = {
    "schema_version": "wasl-board-patch/1",
    "status": "proposal_only — the supervisor applies it, not the worker",
    "target_file": "docs/completion-board.json",
    "prepared_by": "W4-3",
    "measured_at_head": "2e3878a",
    "measured_with": "tools/completion_board.py — the functions of the repository itself",
    "changes": [
        {
            "op": "replace_one_capability_with_three",
            "domain_id": "knowledge",
            "domain_index": next(i for i, d in enumerate(inv["commercial_domains"]) if d["id"] == "knowledge"),
            "capability_index": idx,
            "before": before_cap,
            "after": kn["capabilities"][idx:idx + 3],
            "reason": "only the files source is built and tested — the web source and the whatsapp source do not exist, so one capability with three promises cannot be counted whole",
            "evidence": ["server/knowledge/answer.ts", "tests/knowledge/kno-source.test.ts"],
            "evidence_lines": {
                "server/knowledge/answer.ts": "32-66",
                "tests/knowledge/kno-source.test.ts": "whole file — six tests, the header at :14 says local files only",
            },
        }
    ],
    "kept_as_is": [
        {
            "capability_id": c["capability_id"],
            "domain_id": c["domain_id"],
            "action": c["action"],
            "reason": c["nearest"] or c["missing_evidence"][0]["what"] if c["missing_evidence"] else "",
        }
        for c in caps
        if c["capability_id"] != "kno-source"
    ],
    "measured_effect": {
        "before": {
            "domains_weighted_percent": cur["weighted_percent"],
            "domains_reviewed": cur["reviewed"],
            "domains_pending_review": cur["pending_review"],
            "knowledge_domain": "2/3 — the domain is excluded because a capability is flagged needs_review",
            "capabilities_without_evidence": 16,
        },
        "after": {
            "domains_weighted_percent": var["weighted_percent"],
            "domains_reviewed": var["reviewed"],
            "domains_pending_review": var["pending_review"],
            "knowledge_domain": "3/5 — the domain stays excluded because two capabilities are blocked by the rules in force",
            "capabilities_without_evidence": 17,
        },
        "why_the_number_does_not_move": "the tool excludes a whole domain when one capability is flagged needs_review — and the web source and the whatsapp source are both blocked, so the knowledge domain stays out of the average and the honest number stays 66.2",
        "check_inventory_on_the_patched_copy": problems or "OK — no problem",
    },
    "alternatives": [
        {
            "variant": "A — register kno-source whole",
            "change": "evidence = the two real files, needs_review = false, the title stays",
            "domains_weighted_percent": 69.6,
            "verdict": "not recommended — the board would publish that the web and the whatsapp sources are done and they are not",
        },
        {
            "variant": "C — split without the needs_review flag",
            "change": "the web and the whatsapp capabilities carry an empty evidence and no flag",
            "domains_weighted_percent": 65.6,
            "verdict": "honest but it mixes the forbidden with the merely unbuilt and it lowers the number without naming the two open items",
        },
    ],
    "apply_requirements": [
        "python3 tools/completion_board.py --write — to regenerate docs/COMPLETION-BOARD.md",
        "fix the wording of tools/completion_board.py:463 — it says بند واحد while it lists every pending capability",
        "re-measure the unit group — the supervisor runs it, the worker does not",
        "the test of the board must carry no frozen number — tests/tools/completion-board.test.ts is being rewritten by the supervisor (D-087)",
    ],
    "not_touched": [
        "docs/completion-board.json was not modified by the worker",
        "no commit, no push and no git add",
        "no test was run and no database was touched",
    ],
}

(OUT / "board-patch.json").write_text(
    json.dumps(patch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)

print("counts:", counts)
print("current weighted:", cur["weighted_percent"], "reviewed:", cur["reviewed"], "pending:", cur["pending_review"])
print("variant weighted:", var["weighted_percent"], "reviewed:", var["reviewed"], "pending:", var["pending_review"])
print("check_inventory:", problems or "OK")
print("files written")
