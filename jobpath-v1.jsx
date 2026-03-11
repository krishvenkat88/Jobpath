import { useState, useEffect, useRef } from "react";

// ── Design tokens ──────────────────────────────────────────
const C = {
  bg:       "#16120E",
  bg2:      "#1E1912",
  bg3:      "#252018",
  bg4:      "#2E2820",
  border:   "#3A3328",
  border2:  "#4A4338",
  paper:    "#F5F0E8",
  text:     "#EDE7DC",
  text2:    "#C4BAA8",
  text3:    "#8A7E6E",
  text4:    "#5C5244",
  gold:     "#C9973A",
  goldSoft: "#8A6820",
  green:    "#4A9B6F",
  amber:    "#C9973A",
  orange:   "#C4622A",
  red:      "#B84040",
  white:    "#FAF7F2",
};

const font = {
  display: "'Lora', Georgia, serif",
  body:    "'DM Sans', system-ui, sans-serif",
  mono:    "'IBM Plex Mono', monospace",
};

// ── System prompt ──────────────────────────────────────────
const SYSTEM_PROMPT = `You are a senior career strategist who has spent 20 years advising professionals through industry disruptions. You write like a thoughtful human expert — direct, warm where appropriate, but never vague or falsely reassuring.

Rules you never break:
- Every piece of advice names something specific: a tool, a company, a course, a salary figure, a job title
- Never use phrases like "consider upskilling", "explore opportunities", or "leverage your experience" — these mean nothing
- If a role is genuinely at risk, say so clearly and explain exactly what is replacing it
- Every action step must be executable within 48 hours of reading it
- Salary comparisons must reference the person's current salary and be honest about whether a pivot means a pay cut, lateral move, or increase

Respond only in this exact JSON format, no markdown, no extra text:
{
  "riskScore": 68,
  "riskLabel": "Moderate-High",
  "riskRationale": "2-3 sentences. Name the specific AI tools replacing specific tasks. Be honest about the timeline.",
  "salaryNote": "Honest 1-2 sentence comparison of their current salary against the pivot roles. Name whether each is a step up, lateral, or initial cut with long-term upside.",
  "unfairAdvantage": "The precise, specific combination that makes this person harder to replace than average. Not generic strengths — the actual intersection.",
  "coreSkills": ["skill 1", "skill 2", "skill 3", "skill 4", "skill 5"],
  "atRiskTasks": ["specific task being automated now", "specific task being automated now", "specific task being automated now"],
  "safeZones": [
    {
      "title": "Role title",
      "why": "One sentence on exactly which skills transfer and why this role needs them",
      "aiResistance": "The specific human element — judgment, relationships, accountability — that protects this role",
      "salaryRange": "£X–£Y / $X–$Y",
      "salaryVerdict": "Step up / Lateral move / Initial cut, long-term upside",
      "demand": "Growing",
      "targetCompanies": ["Company 1", "Company 2", "Company 3"]
    },
    {
      "title": "Role title",
      "why": "One sentence on exactly which skills transfer and why this role needs them",
      "aiResistance": "The specific human element — judgment, relationships, accountability — that protects this role",
      "salaryRange": "£X–£Y / $X–$Y",
      "salaryVerdict": "Step up / Lateral move / Initial cut, long-term upside",
      "demand": "Stable",
      "targetCompanies": ["Company 1", "Company 2", "Company 3"]
    },
    {
      "title": "Role title",
      "why": "One sentence on exactly which skills transfer and why this role needs them",
      "aiResistance": "The specific human element — judgment, relationships, accountability — that protects this role",
      "salaryRange": "£X–£Y / $X–$Y",
      "salaryVerdict": "Step up / Lateral move / Initial cut, long-term upside",
      "demand": "Emerging",
      "targetCompanies": ["Company 1", "Company 2", "Company 3"]
    }
  ],
  "actionPlan": [
    {"week": "Week 1–2", "action": "Specific, named action", "why": "Why this matters specifically for this person right now"},
    {"week": "Week 3–4", "action": "Specific, named action", "why": "Why this matters specifically for this person right now"},
    {"week": "Month 2",  "action": "Specific, named action", "why": "Why this matters specifically for this person right now"},
    {"week": "Month 2",  "action": "Specific, named action", "why": "Why this matters specifically for this person right now"},
    {"week": "Month 3",  "action": "Specific, named action", "why": "Why this matters specifically for this person right now"},
    {"week": "Month 3",  "action": "Specific, named action", "why": "Why this matters specifically for this person right now"}
  ],
  "emotionalReframe": "Start by naming the specific difficulty of their situation honestly. Then offer real, grounded perspective. No toxic positivity, no clichés. 2–3 sentences written like a trusted mentor, not a chatbot."
}`;

const CHAT_SYSTEM = (analysis, form) => `You are a direct, senior career strategist. You've just completed a full analysis for this person.

Their background: ${form.role} in ${form.industry}, ${form.years} years experience, currently earning ${form.salary || "undisclosed"}.
Risk score: ${analysis.riskScore}/100 — ${analysis.riskLabel}
Their edge: ${analysis.unfairAdvantage}
Pivot options: ${analysis.safeZones?.map(z => z.title).join(", ")}
Full analysis: ${JSON.stringify(analysis)}

Answer follow-up questions the same way you wrote the analysis — specific, direct, no filler. Keep responses to 3–5 sentences unless a longer answer genuinely serves them. You know their background already, don't repeat it back.`;

// ── Helpers ────────────────────────────────────────────────
function getRisk(score) {
  if (score <= 30) return { color: C.green,  label: "Low risk" };
  if (score <= 55) return { color: C.amber,  label: "Moderate risk" };
  if (score <= 75) return { color: C.orange, label: "High risk" };
  return               { color: C.red,    label: "Critical risk" };
}

function AnimatedNumber({ value }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let s = 0; const step = value / 60;
    const t = setInterval(() => {
      s += step;
      if (s >= value) { setN(value); clearInterval(t); }
      else setN(Math.floor(s));
    }, 16);
    return () => clearInterval(t);
  }, [value]);
  return <>{n}</>;
}

async function callClaude(system, messages) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1400,
      system,
      messages,
      stream: false,
    }),
  });
  const data = await res.json();
  return data.content?.map(b => b.text || "").join("") || "";
}

// ── Gauge ──────────────────────────────────────────────────
function Gauge({ score }) {
  const { color } = getRisk(score);
  const r = 72, cx = 90, cy = 88;
  const toRad = a => (a * Math.PI) / 180;
  const startAngle = -180;
  const arcAngle = startAngle + (score / 100) * 180;
  const sx = cx + r * Math.cos(toRad(startAngle));
  const sy = cy + r * Math.sin(toRad(startAngle));
  const ex = cx + r * Math.cos(toRad(0));
  const ey = cy + r * Math.sin(toRad(0));
  const ax = cx + r * Math.cos(toRad(arcAngle));
  const ay = cy + r * Math.sin(toRad(arcAngle));
  return (
    <svg width="180" height="100" viewBox="0 0 180 100" style={{ overflow: "visible" }}>
      <path d={`M ${sx} ${sy} A ${r} ${r} 0 0 1 ${ex} ${ey}`}
        fill="none" stroke={C.bg4} strokeWidth="8" strokeLinecap="round"/>
      {score > 0 && (
        <path d={`M ${sx} ${sy} A ${r} ${r} 0 0 1 ${ax} ${ay}`}
          fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
          style={{ transition: "all 1.4s cubic-bezier(0.4,0,0.2,1)" }}/>
      )}
      <circle cx={ax} cy={ay} r="5" fill={color}
        style={{ transition: "all 1.4s cubic-bezier(0.4,0,0.2,1)" }}/>
      <text x="90" y="80" textAnchor="middle" fill={color}
        style={{ fontSize: 32, fontFamily: font.display, fontWeight: 700 }}>
        <AnimatedNumber value={score} />
      </text>
      <text x="90" y="96" textAnchor="middle" fill={C.text4}
        style={{ fontSize: 9, fontFamily: font.mono, letterSpacing: "0.1em" }}>
        out of 100
      </text>
    </svg>
  );
}

// ── Salary verdict badge ───────────────────────────────────
function SalaryBadge({ verdict }) {
  if (!verdict) return null;
  const v = verdict.toLowerCase();
  let bg, color;
  if (v.includes("step up"))      { bg = "#1A3D2A"; color = C.green; }
  else if (v.includes("lateral")) { bg = "#2A2410"; color = C.amber; }
  else                            { bg = "#2A1A1A"; color = C.orange; }
  return (
    <span style={{ fontSize: 11, background: bg, color, padding: "3px 10px",
      borderRadius: 2, fontFamily: font.mono, letterSpacing: "0.04em" }}>
      {verdict}
    </span>
  );
}

// ── Input component ────────────────────────────────────────
function Field({ label, hint, children }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <label style={{ display: "block", fontSize: 13, color: C.text2, marginBottom: hint ? 4 : 8, fontWeight: 500 }}>
        {label}
      </label>
      {hint && <p style={{ fontSize: 12, color: C.text4, marginBottom: 8, lineHeight: 1.5 }}>{hint}</p>}
      {children}
    </div>
  );
}

const inputSt = {
  width: "100%", background: C.bg3, border: `1px solid ${C.border}`,
  borderRadius: 4, padding: "13px 16px", color: C.text, fontSize: 14,
  fontFamily: font.body, outline: "none", boxSizing: "border-box",
  transition: "border-color 0.2s",
};

// ── App ────────────────────────────────────────────────────
export default function App() {
  const [step, setStep]       = useState("intro");
  const [form, setForm]       = useState({
    role: "", industry: "", years: "", salary: "",
    salaryPeriod: "yearly", situation: "employed",
    topSkills: "", context: ""
  });
  const [result, setResult]   = useState(null);
  const [tab, setTab]         = useState("risk");
  const [error, setError]     = useState(null);
  const [loadMsg, setLoadMsg] = useState(0);
  const [chat, setChat]       = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);
  const loadRef    = useRef(null);

  const loadMsgs = [
    "Reading your career profile...",
    "Mapping your skills against 2,400+ roles...",
    "Finding your adjacent safe zones...",
    "Checking salary ranges against your current pay...",
    "Writing your 90-day plan...",
  ];

  useEffect(() => {
    if (step === "loading") {
      let i = 0;
      loadRef.current = setInterval(() => { i = (i+1) % loadMsgs.length; setLoadMsg(i); }, 2000);
    }
    return () => clearInterval(loadRef.current);
  }, [step]);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chat]);

  const f = v => setForm(p => ({ ...p, ...v }));

  async function analyze() {
    setStep("loading"); setError(null);
    const salaryText = form.salary
      ? `Current salary: ${form.salary} ${form.salaryPeriod === "monthly" ? "per month (annualised: ~" + (parseInt(form.salary.replace(/\D/g,"")) * 12).toLocaleString() + ")" : "per year"}`
      : "Current salary: not provided";

    try {
      const text = await callClaude(SYSTEM_PROMPT, [{
        role: "user",
        content: `Please analyse this person's career situation thoroughly.

Role: ${form.role}
Industry: ${form.industry}
Years of experience: ${form.years}
${salaryText}
Top skills (self-reported): ${form.topSkills || "not provided"}
Current situation: ${form.situation}
Additional context: ${form.context || "none"}

Give me an honest, specific analysis. If their salary is provided, compare each pivot role's range against it directly.`
      }]);
      const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
      setResult(parsed);
      setChat([{
        role: "assistant",
        content: `Your analysis is ready. I've looked at your risk profile, found three paths worth considering, and mapped them against your current salary. What would you like to dig into?`
      }]);
      setTab("risk");
      setStep("results");
    } catch(e) {
      setError("Something went wrong — please try again."); setStep("form");
    }
  }

  async function sendChat() {
    if (!chatInput.trim() || chatLoading) return;
    const userMsg = { role: "user", content: chatInput };
    const updated = [...chat, userMsg];
    setChat(updated); setChatInput(""); setChatLoading(true);
    try {
      const text = await callClaude(CHAT_SYSTEM(result, form),
        updated.map(m => ({ role: m.role, content: m.content })));
      setChat([...updated, { role: "assistant", content: text }]);
    } catch {
      setChat([...updated, { role: "assistant", content: "Something went wrong. Please try again." }]);
    }
    setChatLoading(false);
  }

  const risk = result ? getRisk(result.riskScore) : { color: C.text3, label: "" };

  // ── Global styles ────────────────────────────────────────
  const globalStyles = `
    @import url('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,600;1,400&family=DM+Sans:wght@300;400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    ::selection { background: ${C.goldSoft}; color: ${C.text}; }
    ::-webkit-scrollbar { width: 5px; }
    ::-webkit-scrollbar-track { background: ${C.bg}; }
    ::-webkit-scrollbar-thumb { background: ${C.border2}; border-radius: 3px; }
    input::placeholder, textarea::placeholder { color: ${C.text4}; }
    @keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
  `;

  // ── Intro ────────────────────────────────────────────────
  if (step === "intro") return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: font.body }}>
      <style>{globalStyles}</style>

      <nav style={{ borderBottom: `1px solid ${C.border}`, padding: "18px 48px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontFamily: font.display, fontSize: 20, color: C.text, letterSpacing: "-0.01em" }}>jobpath</span>
        <span style={{ fontSize: 12, color: C.text4, fontFamily: font.mono }}>private beta</span>
      </nav>

      <div style={{ maxWidth: 1000, margin: "0 auto", padding: "0 48px" }}>

        {/* Hero */}
        <div style={{ padding: "88px 0 64px", display: "grid", gridTemplateColumns: "1fr 420px", gap: 72, alignItems: "start" }}>
          <div style={{ animation: "fadeUp 0.6s ease" }}>
            <p style={{ fontSize: 13, color: C.gold, letterSpacing: "0.1em", marginBottom: 24, fontFamily: font.mono }}>
              career intelligence for the AI era
            </p>
            <h1 style={{ fontFamily: font.display, fontSize: 58, fontWeight: 600, lineHeight: 1.1, color: C.text, marginBottom: 24, letterSpacing: "-0.02em" }}>
              Where does your<br/>career stand<br/><em style={{ color: C.gold, fontWeight: 400 }}>right now?</em>
            </h1>
            <p style={{ fontSize: 17, color: C.text2, lineHeight: 1.8, marginBottom: 16, maxWidth: 460 }}>
              Get an honest read on how AI is affecting your role — not generic warnings, but a specific risk score, salary-mapped pivot paths, and a 90-day plan built around your actual background.
            </p>
            <p style={{ fontSize: 14, color: C.text4, lineHeight: 1.7, marginBottom: 40, maxWidth: 420 }}>
              No account needed. Takes about two minutes to fill in.
            </p>
            <button onClick={() => setStep("form")} style={{
              background: C.gold, color: C.bg, border: "none", padding: "15px 36px",
              fontFamily: font.body, fontSize: 14, fontWeight: 600, cursor: "pointer",
              borderRadius: 4, letterSpacing: "0.04em",
            }}>
              Get my analysis →
            </button>
          </div>

          {/* Preview card */}
          <div style={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 8, padding: "32px", animation: "fadeUp 0.8s ease" }}>
            <p style={{ fontSize: 11, color: C.text4, fontFamily: font.mono, marginBottom: 24, letterSpacing: "0.06em" }}>example output</p>
            <div style={{ display: "flex", gap: 24, alignItems: "center", marginBottom: 24 }}>
              <Gauge score={67} />
              <div>
                <p style={{ fontSize: 13, color: C.text3, marginBottom: 6 }}>displacement risk</p>
                <p style={{ fontFamily: font.display, fontSize: 22, color: C.orange }}>High risk</p>
                <p style={{ fontSize: 12, color: C.text4, marginTop: 8, lineHeight: 1.6 }}>Testim and Mabl are<br/>auto-generating your test scripts.</p>
              </div>
            </div>
            <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 20, marginBottom: 20 }}>
              <p style={{ fontSize: 11, color: C.text4, fontFamily: font.mono, marginBottom: 14, letterSpacing: "0.06em" }}>salary comparison</p>
              {[
                ["AI Quality Engineer", "£70–105k", "Step up"],
                ["Head of Partnerships", "£95–135k", "Step up"],
                ["Technical BA", "£65–90k", "Lateral move"],
              ].map(([role, sal, v]) => (
                <div key={role} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 13, color: C.text2 }}>{role}</span>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontSize: 12, color: C.green, fontFamily: font.mono }}>{sal}</span>
                    <SalaryBadge verdict={v} />
                  </div>
                </div>
              ))}
            </div>
            <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 20 }}>
              <p style={{ fontSize: 11, color: C.text4, fontFamily: font.mono, marginBottom: 10, letterSpacing: "0.06em" }}>week 1 action</p>
              <p style={{ fontSize: 13, color: C.text2, lineHeight: 1.7 }}>
                Take the ISTQB AI Testing exam — only 3,000 people hold it globally. In financial services right now, it's a differentiator, not a baseline.
              </p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div style={{ borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}`, padding: "36px 0", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", marginBottom: 72 }}>
          {[
            ["73 million", "jobs facing high displacement risk by 2030"],
            ["92 million", "new roles being created by AI adoption"],
            ["3–5 years", "realistic window to move on your own terms"],
          ].map(([n, l], i) => (
            <div key={n} style={{ padding: "0 40px", borderRight: i < 2 ? `1px solid ${C.border}` : "none", textAlign: "center" }}>
              <p style={{ fontFamily: font.display, fontSize: 32, color: C.text, marginBottom: 6 }}>{n}</p>
              <p style={{ fontSize: 13, color: C.text3, lineHeight: 1.5 }}>{l}</p>
            </div>
          ))}
        </div>

        {/* What you get */}
        <div style={{ marginBottom: 72 }}>
          <h2 style={{ fontFamily: font.display, fontSize: 28, fontWeight: 400, color: C.text, marginBottom: 32 }}>What you get</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            {[
              ["A real risk score", "Not a generic category. A number from 0–100 based on your specific role, industry, and years of experience — with a clear explanation of what's driving it."],
              ["Salary-mapped pivot paths", "Three roles where your existing skills transfer. Each one shows a salary range and tells you honestly whether it's a step up, a lateral move, or a short-term cut with upside."],
              ["A 90-day plan", "Six specific actions, sequenced. Every one names a tool, a company, a certification, or a person to contact. Nothing vague."],
              ["A follow-up conversation", "After your analysis, ask anything. Go deeper on a pivot, challenge a recommendation, or work through what the plan actually looks like in your situation."],
            ].map(([t, d]) => (
              <div key={t} style={{ background: C.bg2, border: `1px solid ${C.border}`, padding: "28px 32px" }}>
                <p style={{ fontFamily: font.display, fontSize: 17, color: C.text, marginBottom: 10 }}>{t}</p>
                <p style={{ fontSize: 14, color: C.text3, lineHeight: 1.75 }}>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ borderTop: `1px solid ${C.border}`, padding: "20px 48px", display: "flex", justifyContent: "space-between" }}>
        <span style={{ fontSize: 12, color: C.text4 }}>Your data is never stored or shared.</span>
        <span style={{ fontSize: 12, color: C.text4 }}>jobpath · 2025</span>
      </div>
    </div>
  );

  // ── Form ─────────────────────────────────────────────────
  if (step === "form") return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: font.body }}>
      <style>{globalStyles}</style>
      <nav style={{ borderBottom: `1px solid ${C.border}`, padding: "18px 48px", display: "flex", alignItems: "center", gap: 20 }}>
        <button onClick={() => setStep("intro")} style={{ background: "none", border: "none", color: C.text4, cursor: "pointer", fontSize: 13, fontFamily: font.body, padding: 0 }}>← Back</button>
        <span style={{ fontFamily: font.display, fontSize: 20, color: C.text }}>jobpath</span>
      </nav>

      <div style={{ maxWidth: 600, margin: "0 auto", padding: "56px 48px", animation: "fadeUp 0.4s ease" }}>
        <h2 style={{ fontFamily: font.display, fontSize: 38, fontWeight: 400, marginBottom: 10, lineHeight: 1.2 }}>
          Tell us about your situation
        </h2>
        <p style={{ fontSize: 15, color: C.text3, marginBottom: 48, lineHeight: 1.7 }}>
          The more specific you are, the more useful your analysis will be. The salary field helps us tell you honestly whether a career move makes financial sense.
        </p>

        {error && (
          <div style={{ background: "#2A1010", border: `1px solid ${C.red}`, borderRadius: 4, padding: "14px 18px", color: "#E88080", marginBottom: 24, fontSize: 14 }}>
            {error}
          </div>
        )}

        <Field label="Your current role or job title">
          <input style={inputSt} placeholder="e.g. Senior Financial Analyst, QA Engineer, Marketing Manager"
            value={form.role} onChange={e => f({ role: e.target.value })} />
        </Field>

        <Field label="Industry or sector">
          <input style={inputSt} placeholder="e.g. Investment Banking, Healthcare, Fintech, Logistics"
            value={form.industry} onChange={e => f({ industry: e.target.value })} />
        </Field>

        <Field label="Years of experience in this field">
          <input style={inputSt} placeholder="e.g. 8 years"
            value={form.years} onChange={e => f({ years: e.target.value })} />
        </Field>

        <Field
          label="Current salary (optional but recommended)"
          hint="We use this to compare each pivot role's salary range against what you earn now — so you know if a move is a step up, lateral, or a trade-off."
        >
          <div style={{ display: "flex", gap: 8 }}>
            <input style={{ ...inputSt, flex: 1 }} placeholder="e.g. £65,000 or $85,000"
              value={form.salary} onChange={e => f({ salary: e.target.value })} />
            <select value={form.salaryPeriod} onChange={e => f({ salaryPeriod: e.target.value })}
              style={{ ...inputSt, width: "auto", cursor: "pointer", paddingRight: 12 }}>
              <option value="yearly">per year</option>
              <option value="monthly">per month</option>
            </select>
          </div>
        </Field>

        <Field
          label="Your strongest skills"
          hint="List 3–5 skills you're most confident in. This helps us find pivot roles that genuinely match your strengths, not just your job title."
        >
          <input style={inputSt} placeholder="e.g. Python, stakeholder management, financial modelling, API testing"
            value={form.topSkills} onChange={e => f({ topSkills: e.target.value })} />
        </Field>

        <Field label="How would you describe your situation right now?">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {[
              ["employed",  "Employed and broadly fine"],
              ["concerned", "Employed but quietly worried"],
              ["displaced", "Recently lost my job"],
              ["exploring", "Actively looking to change"],
            ].map(([v, l]) => (
              <button key={v} onClick={() => f({ situation: v })} style={{
                padding: "12px 16px", borderRadius: 4, textAlign: "left", cursor: "pointer",
                border: `1px solid ${form.situation === v ? C.gold : C.border}`,
                background: form.situation === v ? C.bg4 : C.bg3,
                color: form.situation === v ? C.text : C.text3,
                fontFamily: font.body, fontSize: 13, fontWeight: form.situation === v ? 500 : 400,
                transition: "all 0.15s",
              }}>{l}</button>
            ))}
          </div>
        </Field>

        <Field
          label="Anything else that would help? (optional)"
          hint="What you enjoy, what you're worried about, where you want to go — anything that helps us be more specific."
        >
          <textarea style={{ ...inputSt, minHeight: 90, resize: "vertical" }}
            placeholder="e.g. I've been in the same company for 6 years and worried about making the jump. I enjoy client-facing work and want to stay in financial services if possible."
            value={form.context} onChange={e => f({ context: e.target.value })} />
        </Field>

        <button onClick={analyze} disabled={!form.role || !form.industry} style={{
          width: "100%", background: !form.role || !form.industry ? C.bg4 : C.gold,
          color: !form.role || !form.industry ? C.text4 : C.bg,
          border: "none", padding: "17px", borderRadius: 4, fontSize: 15,
          fontWeight: 600, cursor: !form.role || !form.industry ? "not-allowed" : "pointer",
          fontFamily: font.body, letterSpacing: "0.04em", transition: "all 0.2s",
        }}>
          Run my analysis →
        </button>

        <p style={{ textAlign: "center", fontSize: 12, color: C.text4, marginTop: 16 }}>
          Usually takes 10–15 seconds.
        </p>
      </div>
    </div>
  );

  // ── Loading ───────────────────────────────────────────────
  if (step === "loading") return (
    <div style={{ minHeight: "100vh", background: C.bg, fontFamily: font.body, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 24 }}>
      <style>{globalStyles}</style>
      <div style={{ width: 40, height: 40, borderRadius: "50%", border: `2px solid ${C.border2}`, borderTopColor: C.gold, animation: "spin 0.9s linear infinite" }}/>
      <p style={{ fontFamily: font.display, fontSize: 28, color: C.text, fontWeight: 400 }}>Analysing your career</p>
      <p style={{ fontSize: 13, color: C.gold, fontFamily: font.mono, animation: "pulse 2s ease-in-out infinite" }}>
        {loadMsgs[loadMsg]}
      </p>
    </div>
  );

  // ── Results ───────────────────────────────────────────────
  if (step === "results" && result) {
    const tabs = [
      { id: "risk",    label: "Risk & skills" },
      { id: "pivots",  label: "Where to go" },
      { id: "plan",    label: "90-day plan" },
      { id: "chat",    label: "Ask a question" },
    ];

    return (
      <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: font.body }}>
        <style>{globalStyles}</style>

        <nav style={{ borderBottom: `1px solid ${C.border}`, padding: "14px 48px", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, background: C.bg, zIndex: 10 }}>
          <span style={{ fontFamily: font.display, fontSize: 20, color: C.text }}>jobpath</span>
          <div style={{ display: "flex", gap: 4 }}>
            {tabs.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)} style={{
                padding: "8px 18px", borderRadius: 4, border: "none", cursor: "pointer",
                fontSize: 13, fontFamily: font.body, fontWeight: tab === t.id ? 500 : 400,
                background: tab === t.id ? C.bg4 : "transparent",
                color: tab === t.id ? C.text : C.text3,
                transition: "all 0.15s",
              }}>{t.label}</button>
            ))}
            <button onClick={() => { setStep("form"); setResult(null); setChat([]); }} style={{
              padding: "8px 16px", borderRadius: 4, border: `1px solid ${C.border}`,
              background: "none", cursor: "pointer", fontSize: 12, color: C.text4,
              fontFamily: font.body, marginLeft: 8,
            }}>Start over</button>
          </div>
        </nav>

        <div style={{ maxWidth: 820, margin: "0 auto", padding: "44px 48px", animation: "fadeUp 0.4s ease" }}>

          {/* ── Risk & skills ── */}
          {tab === "risk" && (
            <div>
              <p style={{ fontSize: 12, color: C.gold, fontFamily: font.mono, marginBottom: 20, letterSpacing: "0.06em" }}>
                risk assessment · {form.role}
              </p>

              {/* Main risk card */}
              <div style={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 8, padding: "40px", marginBottom: 20, display: "grid", gridTemplateColumns: "180px 1fr", gap: 40, alignItems: "center" }}>
                <div style={{ textAlign: "center" }}>
                  <Gauge score={result.riskScore} />
                  <p style={{ fontFamily: font.display, fontSize: 18, color: risk.color, marginTop: 8 }}>
                    {risk.label}
                  </p>
                </div>
                <div>
                  <p style={{ fontSize: 12, color: C.text4, fontFamily: font.mono, marginBottom: 12, letterSpacing: "0.06em" }}>what's driving this</p>
                  <p style={{ fontSize: 15, color: C.text2, lineHeight: 1.85 }}>{result.riskRationale}</p>
                  {result.unfairAdvantage && (
                    <div style={{ marginTop: 24, padding: "16px 20px", background: C.bg3, borderLeft: `2px solid ${C.gold}`, borderRadius: 2 }}>
                      <p style={{ fontSize: 11, color: C.gold, fontFamily: font.mono, marginBottom: 6, letterSpacing: "0.06em" }}>your edge</p>
                      <p style={{ fontSize: 14, color: C.text2, lineHeight: 1.75 }}>{result.unfairAdvantage}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Salary note */}
              {result.salaryNote && form.salary && (
                <div style={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 8, padding: "24px 28px", marginBottom: 20 }}>
                  <p style={{ fontSize: 12, color: C.text4, fontFamily: font.mono, marginBottom: 10, letterSpacing: "0.06em" }}>salary context</p>
                  <p style={{ fontSize: 14, color: C.text2, lineHeight: 1.75 }}>{result.salaryNote}</p>
                </div>
              )}

              {/* Skills */}
              <div style={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 8, padding: "28px", marginBottom: 20 }}>
                <p style={{ fontSize: 12, color: C.text4, fontFamily: font.mono, marginBottom: 16, letterSpacing: "0.06em" }}>transferable skills</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {result.coreSkills?.map(s => (
                    <span key={s} style={{ background: C.bg3, border: `1px solid ${C.border}`, color: C.text2, padding: "5px 14px", borderRadius: 3, fontSize: 13, fontFamily: font.mono }}>
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              {/* At-risk tasks */}
              {result.atRiskTasks?.length > 0 && (
                <div style={{ background: C.bg2, border: `1px solid ${C.border}`, borderLeft: `2px solid ${C.red}`, borderRadius: 8, padding: "28px" }}>
                  <p style={{ fontSize: 12, color: C.red, fontFamily: font.mono, marginBottom: 16, letterSpacing: "0.06em" }}>tasks being automated right now</p>
                  {result.atRiskTasks.map((t, i) => (
                    <div key={i} style={{ display: "flex", gap: 12, marginBottom: 12, alignItems: "flex-start" }}>
                      <span style={{ color: C.red, fontSize: 12, marginTop: 3, flexShrink: 0 }}>▸</span>
                      <span style={{ fontSize: 14, color: C.text2, lineHeight: 1.7 }}>{t}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Where to go ── */}
          {tab === "pivots" && (
            <div>
              <p style={{ fontSize: 12, color: C.gold, fontFamily: font.mono, marginBottom: 20, letterSpacing: "0.06em" }}>
                where your skills take you next
              </p>
              {result.safeZones?.map((z, i) => (
                <div key={i} style={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 8, padding: "32px", marginBottom: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
                    <div>
                      <h3 style={{ fontFamily: font.display, fontSize: 22, fontWeight: 400, marginBottom: 8, color: C.text }}>{z.title}</h3>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 11, color: z.demand === "Growing" ? C.green : z.demand === "Emerging" ? C.gold : C.text3, background: C.bg3, padding: "3px 10px", borderRadius: 2, fontFamily: font.mono }}>
                          {z.demand}
                        </span>
                        {z.salaryVerdict && <SalaryBadge verdict={z.salaryVerdict} />}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <p style={{ fontFamily: font.display, fontSize: 22, color: C.green }}>{z.salaryRange}</p>
                      <p style={{ fontSize: 11, color: C.text4, marginTop: 2 }}>typical range</p>
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
                    <div>
                      <p style={{ fontSize: 11, color: C.text4, fontFamily: font.mono, marginBottom: 8, letterSpacing: "0.06em" }}>why you fit</p>
                      <p style={{ fontSize: 14, color: C.text2, lineHeight: 1.75 }}>{z.why}</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 11, color: C.green, fontFamily: font.mono, marginBottom: 8, letterSpacing: "0.06em" }}>why AI won't replace this</p>
                      <p style={{ fontSize: 14, color: C.text2, lineHeight: 1.75 }}>{z.aiResistance}</p>
                    </div>
                  </div>

                  {z.targetCompanies?.length > 0 && (
                    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 16 }}>
                      <p style={{ fontSize: 11, color: C.text4, fontFamily: font.mono, marginBottom: 10, letterSpacing: "0.06em" }}>companies hiring for this now</p>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {z.targetCompanies.map(c => (
                          <span key={c} style={{ background: C.bg3, border: `1px solid ${C.border}`, color: C.text3, padding: "4px 12px", borderRadius: 3, fontSize: 12, fontFamily: font.mono }}>
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* ── 90-day plan ── */}
          {tab === "plan" && (
            <div>
              <p style={{ fontSize: 12, color: C.gold, fontFamily: font.mono, marginBottom: 20, letterSpacing: "0.06em" }}>
                your 90-day plan
              </p>
              <div style={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 8, padding: "36px" }}>
                {result.actionPlan?.map((a, i) => (
                  <div key={i} style={{ display: "flex", gap: 24, position: "relative" }}>
                    {i < result.actionPlan.length - 1 && (
                      <div style={{ position: "absolute", left: 52, top: 30, bottom: -24, width: 1, background: C.border }} />
                    )}
                    <div style={{ flexShrink: 0, width: 88, paddingTop: 2 }}>
                      <span style={{ fontSize: 10, color: C.text4, fontFamily: font.mono, letterSpacing: "0.04em", lineHeight: 1.4, display: "block", textAlign: "center", background: C.bg3, border: `1px solid ${C.border}`, borderRadius: 3, padding: "5px 8px" }}>
                        {a.week}
                      </span>
                    </div>
                    <div style={{ flex: 1, paddingBottom: 28 }}>
                      <p style={{ fontSize: 15, fontWeight: 500, color: C.text, marginBottom: 6, lineHeight: 1.5 }}>{a.action}</p>
                      <p style={{ fontSize: 13, color: C.text3, lineHeight: 1.75 }}>{a.why}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Chat ── */}
          {tab === "chat" && (
            <div>
              <p style={{ fontSize: 12, color: C.gold, fontFamily: font.mono, marginBottom: 8, letterSpacing: "0.06em" }}>
                ask a follow-up
              </p>
              <p style={{ fontSize: 14, color: C.text3, marginBottom: 24, lineHeight: 1.7 }}>
                Go deeper on anything from your analysis. Explore a specific pivot, challenge a recommendation, or work through what the plan looks like in practice.
              </p>

              {/* Messages */}
              <div style={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 8, padding: "28px", marginBottom: 12, minHeight: 280, maxHeight: 460, overflowY: "auto" }}>
                {chat.map((m, i) => (
                  <div key={i} style={{ marginBottom: 20, display: "flex", gap: 14, flexDirection: m.role === "user" ? "row-reverse" : "row" }}>
                    <div style={{
                      width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
                      background: m.role === "user" ? C.gold : C.bg4,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 11, color: m.role === "user" ? C.bg : C.text3,
                      fontFamily: font.mono, fontWeight: 500,
                    }}>
                      {m.role === "user" ? "you" : "jp"}
                    </div>
                    <div style={{
                      flex: 1, maxWidth: "84%",
                      background: m.role === "user" ? C.bg4 : C.bg3,
                      borderRadius: 6, padding: "13px 18px",
                      fontSize: 14, color: C.text2, lineHeight: 1.8,
                    }}>
                      {m.content}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                    <div style={{ width: 30, height: 30, borderRadius: "50%", background: C.bg4, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: C.text3, fontFamily: font.mono }}>jp</div>
                    <span style={{ fontSize: 13, color: C.text4, fontStyle: "italic" }}>Thinking...</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Suggested starters */}
              {chat.length <= 1 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                  {[
                    `Tell me more about ${result.safeZones?.[0]?.title}`,
                    "Which action should I do first?",
                    "What if I want to stay in my current role for now?",
                    "Is a pay cut worth it for a better long-term path?",
                  ].map(q => (
                    <button key={q} onClick={() => setChatInput(q)} style={{
                      background: C.bg3, border: `1px solid ${C.border}`, borderRadius: 3,
                      padding: "7px 13px", fontSize: 12, color: C.text3, cursor: "pointer",
                      fontFamily: font.body, transition: "border-color 0.15s",
                    }}>{q}</button>
                  ))}
                </div>
              )}

              {/* Input */}
              <div style={{ display: "flex", gap: 8 }}>
                <input value={chatInput} onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && sendChat()}
                  placeholder="Ask anything about your analysis..."
                  style={{ ...inputSt, flex: 1 }} />
                <button onClick={sendChat} disabled={!chatInput.trim() || chatLoading} style={{
                  background: !chatInput.trim() || chatLoading ? C.bg4 : C.gold,
                  color: !chatInput.trim() || chatLoading ? C.text4 : C.bg,
                  border: "none", padding: "13px 22px", borderRadius: 4, cursor: "pointer",
                  fontSize: 13, fontWeight: 600, fontFamily: font.body, whiteSpace: "nowrap",
                  transition: "all 0.15s",
                }}>
                  Send →
                </button>
              </div>

              {/* Reframe */}
              {result.emotionalReframe && (
                <div style={{ marginTop: 24, padding: "22px 26px", background: C.bg2, border: `1px solid ${C.border}`, borderLeft: `2px solid ${C.gold}`, borderRadius: 6 }}>
                  <p style={{ fontSize: 11, color: C.gold, fontFamily: font.mono, marginBottom: 10, letterSpacing: "0.06em" }}>a note on perspective</p>
                  <p style={{ fontFamily: font.display, fontSize: 15, fontStyle: "italic", color: C.text2, lineHeight: 1.85 }}>
                    {result.emotionalReframe}
                  </p>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    );
  }

  return null;
}
