// ============================================================
// WASl AI — صفحة الشرح (من غير بوابة: مفيش فيها سر)
// ------------------------------------------------------------
// ⭐ الصفحة دي بتشرح للمالك بالمصري البسيط إيه اللي هيفتح
//   وإيه الفرق بين الشاشات — من غير ما يكتب كلمة سر.
// ============================================================

export function guideHtml() {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WASL AI — ابدأ من هنا</title>
<style>
  :root { --bg:#0e1117; --panel:#161b22; --line:#2a323d; --ink:#e6edf3; --muted:#9aa7b4; --accent:#4c8dff; --warn:#f0a132; --ok:#3fb950; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:"Segoe UI", Tahoma, Arial, sans-serif; line-height:1.9; }
  main { width:min(860px, 94vw); margin:0 auto; padding:28px 0 60px; }
  h1 { font-size:24px; margin:0 0 4px; }
  h2 { font-size:18px; margin:26px 0 6px; }
  p, li { color:var(--muted); font-size:15px; }
  strong { color:var(--ink); }
  .box { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:18px 20px; margin:14px 0; }
  .tag { display:inline-block; border-radius:999px; padding:2px 10px; font-size:12px; border:1px solid var(--line); color:var(--muted); }
  .tag.live { color:var(--ok); border-color:#1d4423; background:#10240f; }
  .tag.wip { color:var(--warn); border-color:#5a3c10; background:#241a08; }
  a { color:var(--accent); }
  form { display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }
  input[type=password] { flex:1 1 200px; padding:11px 12px; border-radius:9px; border:1px solid var(--line); background:#0d1117; color:var(--ink); font-size:15px; }
  button { padding:11px 22px; border-radius:9px; border:0; background:var(--accent); color:#04101f; font-size:15px; font-weight:700; cursor:pointer; }
  label.keep { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--muted); margin-top:8px; }
  ul { padding-inline-start:20px; }
</style>
</head>
<body>
<main>
  <h1>WASL AI — ابدأ من هنا</h1>
  <p>دي نسخة تجريبية من واجهة المشروع. كل البيانات فيها اصطناعية (شخصيات ومحادثات وهمية) — مفيش أي عميل حقيقي.</p>

  <h2>١. إيه أول حاجة هتفتح؟</h2>
  <div class="box">
    <p>أول شاشة اسمها <strong>لوحة المشروع</strong>: فيها كام في المية عمل، وكل بند ناقص مكتوب جنبه <strong>مع سببه</strong> والخطوة الجاية بتاعته. يعني الصفحة دي مرجع: بتقولك في أي لحظة إيه اللي اتعمل وإيه اللي لأ.</p>
    <p>وفوقها وشكلها list — كل شاشة في المشروع: <strong>صندوق الوارد</strong> (الشاشة اللي موظف خدمة العملاء بيقعد عليها كل يوم) · <strong>ملف العميل</strong> · <strong>التذاكر</strong> · <strong>مركز العمل</strong> (غرفة تشغيل النواة).</p>
  </div>

  <h2>٢. إيه الفرق بين الواجهة الرئيسية ومركز العمل؟</h2>
  <div class="box">
    <p><strong>صندوق الوارد</strong> هو الواجهة الرئيسية للمشروع: المحادثات والردود والإسناد وتغيير الحالة. دي اللي بيحكم عليها العميل.</p>
    <p><strong>مركز العمل</strong> مش واجهة العميل — ده <strong>غرفة التشغيل</strong>: بتوريك إزاي النواة بيشتغل جوّه (الطابور، الأدوار، انتقالات الحالة، وإثبات إن كل شركة شايفة بياناتها هي بس). مهم للمطوّر والمشرف.</p>
  </div>

  <h2>٣. إيه اللي لسه ناقص؟</h2>
  <div class="box">
    <p>في القائمة على الجنب، أي شاشة لسه ناقصة عليها <span class="tag wip">قيد التنفيذ</span> وبتعرض جنبها البنود الناقصة بالاسم والرقم — والمصدر لوحة الإنجاز في المستودع، فالرقم بيتحدّث لوحده.</p>
  </div>

  <h2>٤. الموبايل والتابلت واللاب توب</h2>
  <div class="box">
    <p>الغلاف متظبّط على الثلاث: على الموبايل القائمة بتتحوّل لزر بيفتحها، وعلى التابلت بتبقى جنب الشاشة، وعلى اللاب توب بتبقى بعرض مريح. والشاشات اللي جواها متظبطة كمان على الموبايل.</p>
  </div>

  <h2>٥. إزاي تدخل</h2>
  <div class="box">
    <p>اكتب كلمة السر وادخل. ولو عملت العلامة <strong>افتكرني</strong> ⇒ الجلسة تفضل سنة كاملة على الجهاز ده من غير ما تكتب كلمة السر تاني.</p>
    <form method="post" action="/login">
      <input type="password" name="pw" placeholder="كلمة السر" autocomplete="current-password" required>
      <input type="hidden" name="next" value="/">
      <button type="submit">دخول</button>
    </form>
    <label class="keep"><input type="checkbox" name="remember" value="1"> افتكرني على الجهاز ده (سنة كاملة)</label>
    <p>ولو عندك الرابط السريع (اللي فيه مفتاح) ⇒ افتحه وخلاص، من غير كلمة سر.</p>
  </div>

  <p><a href="/">افتح واجهة المشروع</a></p>
</main>
</body>
</html>`;
}
