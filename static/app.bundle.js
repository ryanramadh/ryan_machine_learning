// static/app.js
import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, AlertTriangle, BarChart3, Database, FileSpreadsheet, Layers3, Upload, BrainCircuit, Download, Search, Menu, Gauge, ChevronDown, MessageSquare, ShieldCheck, UserRound, Send, Bell, ArrowRight, CheckCircle2, Clock3, BookOpen, FileText, ExternalLink } from "lucide-react";
var prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
var plotlyNewPlot = Plotly.newPlot.bind(Plotly);
var plotlyReact = Plotly.react.bind(Plotly);
Plotly.newPlot = (id, ...args) => {
  const element = document.getElementById(id);
  if (!element) return Promise.resolve();
  const [data, layout = {}, config] = args;
  const animatedLayout = {
    ...layout,
    transition: prefersReducedMotion ? { duration: 0 } : { duration: 650, easing: "cubic-in-out" }
  };
  return element.classList.contains("js-plotly-plot") ? plotlyReact(element, data, animatedLayout, config) : plotlyNewPlot(element, data, animatedLayout, config);
};
var API_BASE_URL = String(window.API_BASE_URL || "").replace(/\/+$/, "");
var API_READ_ONLY = Boolean(window.API_READ_ONLY);
var STATIC_MODE = !API_BASE_URL && (window.location.hostname.endsWith("github.io") || new URLSearchParams(window.location.search).has("pages"));
var api = async (path, options = {}) => {
  if (API_BASE_URL) {
    const r2 = await fetch(`${API_BASE_URL}${path}`, options);
    if (!r2.ok) {
      const error = await r2.json().catch(() => ({}));
      throw new Error(error.detail || `Request failed (${r2.status})`);
    }
    return r2.json();
  }
  if (STATIC_MODE) {
    const cleanPath = path.split("?")[0];
    const staticFiles = { "/api/summary": "summary.json", "/api/trends": "trends.json", "/api/kmeans": "kmeans.json", "/api/anomaly": "anomaly.json", "/api/tfidf": "tfidf.json", "/api/model": "model.json", "/api/data": "data.json", "/api/requests": "requests.json" };
    if (cleanPath === "/" || cleanPath === "/report.json") {
      const r2 = await fetch(cleanPath === "/" ? "./index.html" : "./report.json");
      if (!r2.ok) throw new Error("Resource unavailable");
      return r2.text();
    }
    if (cleanPath === "/api/requests") {
      const key = "pagesRequests";
      const browserRequests = JSON.parse(localStorage.getItem(key) || "[]");
      if ((options.method || "GET") === "POST") {
        const payload = JSON.parse(options.body || "{}");
        const request = { id: browserRequests.length ? Math.max(...browserRequests.map((r3) => Number(r3.id) || 0)) + 1 : 1, title: payload.title, description: payload.description, requester: payload.requester || "User", unit: payload.unit || "-", status: "New", created_at: (/* @__PURE__ */ new Date()).toISOString() };
        browserRequests.unshift(request);
        localStorage.setItem(key, JSON.stringify(browserRequests));
        return request;
      }
      const r2 = await fetch("./static-data/requests.json");
      const base = r2.ok ? (await r2.json()).requests || [] : [];
      return { requests: [...browserRequests, ...base] };
    }
    if (cleanPath.startsWith("/api/requests/") && cleanPath.endsWith("/status")) {
      const id = Number(cleanPath.split("/")[3]);
      const payload = JSON.parse(options.body || "{}");
      const key = "pagesRequests";
      const requests = JSON.parse(localStorage.getItem(key) || "[]");
      const request = requests.find((r2) => r2.id === id);
      if (!request) throw new Error("Request not found");
      request.status = payload.status;
      localStorage.setItem(key, JSON.stringify(requests));
      return request;
    }
    if (cleanPath === "/api/upload") throw new Error("CSV upload is available in the FastAPI server version");
    const params = new URLSearchParams(path.split("?")[1] || "");
    const requestedK = params.get("k");
    const selectedUnit = params.get("unit");
    const clusterCount = Math.min(8, Math.max(2, Number.parseInt(requestedK || "3", 10) || 3));
    const unitSuffix = selectedUnit ? `-${encodeURIComponent(selectedUnit)}` : "";
    const perUnitFiles = { "/api/summary": `summary${unitSuffix}.json`, "/api/trends": `trends${unitSuffix}.json`, "/api/anomaly": `anomaly${unitSuffix}.json`, "/api/tfidf": `tfidf${unitSuffix}.json`, "/api/model": `model${unitSuffix}.json` };
    const file = cleanPath === "/api/kmeans" ? `kmeans-${clusterCount}${unitSuffix}.json` : selectedUnit && perUnitFiles[cleanPath] ? perUnitFiles[cleanPath] : staticFiles[cleanPath];
    if (file) {
      const r2 = await fetch(`./static-data/${file}`);
      if (!r2.ok) throw new Error("Static data unavailable");
      const payload = await r2.json();
      if (cleanPath === "/api/data" && Array.isArray(payload)) {
        const filtered = selectedUnit ? payload.filter((row) => String(row.unit_code) === selectedUnit) : payload;
        const limit = Math.min(1e3, Math.max(1, Number.parseInt(params.get("limit") || "100", 10) || 100));
        return filtered.slice(0, limit);
      }
      return payload;
    }
    throw new Error("Static action unavailable");
  }
  const r = await fetch(path, options);
  if (!r.ok) throw new Error((await r.json()).detail || "An error occurred");
  return r.json();
};
function Side({ page, setPage, role }) {
  const items = [["dashboard", "Overview", Activity], ["datasheet", "Data Sheet", FileSpreadsheet], ...role === "admin" ? [["data", "Data", Database]] : [], ["cluster", "K-Means", Layers3], ["anomaly", "Anomalies", AlertTriangle], ["tfidf", "TF-IDF", BarChart3], ["model", "Modeling", BrainCircuit], ["report", "Report", BookOpen], ["requests", role === "admin" ? "Incoming requests" : "Requests", MessageSquare]];
  return /* @__PURE__ */ React.createElement("aside", { className: "sidebar" }, /* @__PURE__ */ React.createElement("div", { className: "brand" }, /* @__PURE__ */ React.createElement("div", { className: "brand-mark" }, /* @__PURE__ */ React.createElement(Gauge, { size: 20 })), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "MechE x AI"), /* @__PURE__ */ React.createElement("span", null, "Practical AI Literacy"))), /* @__PURE__ */ React.createElement("div", { className: "lab-badge" }, "R&D / INDUSTRIAL DIAGNOSTICS"), /* @__PURE__ */ React.createElement("nav", null, items.map(([id, label, Icon]) => /* @__PURE__ */ React.createElement("button", { key: id, className: page === id ? "active" : "", onClick: () => setPage(id) }, /* @__PURE__ */ React.createElement(Icon, { size: 18 }), /* @__PURE__ */ React.createElement("span", null, label)))), /* @__PURE__ */ React.createElement("div", { className: "sidebar-contact" }, /* @__PURE__ */ React.createElement(ContactCard, null)));
}
function Header({ unit, setUnit, units, role, setRole }) {
  const [unitQuery, setUnitQuery] = useState(unit);
  useEffect(() => setUnitQuery(unit), [unit]);
  const searchUnit = (value) => {
    setUnitQuery(value);
    const query = value.trim().toLocaleLowerCase();
    const match = units.find((item) => item.toLocaleLowerCase() === query);
    if (match) setUnit(match);
    else if (!query) setUnit("");
  };
  return /* @__PURE__ */ React.createElement("header", { className: "topbar" }, /* @__PURE__ */ React.createElement("button", { className: "menu", "aria-label": "Open navigation" }, /* @__PURE__ */ React.createElement(Menu, { size: 20 })), /* @__PURE__ */ React.createElement("div", { className: "breadcrumb" }, "Analytics ", /* @__PURE__ */ React.createElement("span", null, "/"), " Dashboard"), /* @__PURE__ */ React.createElement("div", { className: "filters" }, /* @__PURE__ */ React.createElement("div", { className: "role-switch", "aria-label": "Role selection" }, /* @__PURE__ */ React.createElement("button", { className: role === "user" ? "active" : "", onClick: () => setRole("user") }, /* @__PURE__ */ React.createElement(UserRound, { size: 14 }), " User"), /* @__PURE__ */ React.createElement("button", { className: role === "admin" ? "active" : "", onClick: () => setRole("admin") }, /* @__PURE__ */ React.createElement(ShieldCheck, { size: 14 }), " Admin")), /* @__PURE__ */ React.createElement("div", { className: "search" }, /* @__PURE__ */ React.createElement(Search, { size: 16 }), /* @__PURE__ */ React.createElement("input", { "aria-label": "Search unit", list: "unit-search-options", value: unitQuery, placeholder: "Search unit...", onChange: (event) => searchUnit(event.target.value), onBlur: () => {
    if (unitQuery.trim() && !units.some((item) => item.toLocaleLowerCase() === unitQuery.trim().toLocaleLowerCase())) setUnitQuery(unit);
  } }), /* @__PURE__ */ React.createElement("datalist", { id: "unit-search-options" }, units.map((item) => /* @__PURE__ */ React.createElement("option", { key: item, value: item })))), /* @__PURE__ */ React.createElement("label", { className: "select" }, /* @__PURE__ */ React.createElement(ChevronDown, { size: 14 }), /* @__PURE__ */ React.createElement("select", { "aria-label": "Filter by unit", value: unit, onChange: (event) => setUnit(event.target.value) }, /* @__PURE__ */ React.createElement("option", { value: "" }, "All units"), units.map((item) => /* @__PURE__ */ React.createElement("option", { key: item, value: item }, item))))));
}
function Metric({ label, value, sub, icon: Icon, color }) {
  return /* @__PURE__ */ React.createElement("div", { className: "metric" }, /* @__PURE__ */ React.createElement("div", { className: `metric-icon ${color}` }, /* @__PURE__ */ React.createElement(Icon, { size: 19 })), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, label), /* @__PURE__ */ React.createElement("strong", null, value), /* @__PURE__ */ React.createElement("small", null, sub)));
}
function Card({ title, action, children, className = "" }) {
  return /* @__PURE__ */ React.createElement("section", { className: `card ${className}` }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("h3", null, title), action), children);
}
function TestingNotes() {
  const notes = [
    ["Data validation", "Ensures the dataset has a valid structure, period, unit, and numeric values.", "The row and unit counts show how much data the system successfully loaded.", Database, "blue"],
    ["K-Means test", "Groups units by usage patterns and breakdown counts. The K value can be changed in the K-Means menu.", "Clusters help distinguish units with similar operating characteristics.", Layers3, "purple"],
    ["Anomaly test", "Isolation Forest identifies data patterns that differ from normal behavior.", "A higher anomaly score means the record requires closer inspection.", AlertTriangle, "red"],
    ["TF-IDF test", "Measures words or phrases that best represent breakdown descriptions.", "The longest TF-IDF bar represents the most dominant breakdown term.", BarChart3, "orange"],
    ["Model test", "Compares Random Forest and Logistic Regression to predict next-month breakdowns.", "Accuracy, precision, recall, F1-score, and ROC-AUC evaluate model performance.", BrainCircuit, "blue"]
  ];
  return /* @__PURE__ */ React.createElement(Card, { title: "Test notes", className: "testing-card" }, /* @__PURE__ */ React.createElement("p", { className: "testing-intro" }, "This section explains the purpose of each analysis and how to read the results."), /* @__PURE__ */ React.createElement("div", { className: "testing-grid" }, notes.map(([title, method, meaning, Icon, color]) => /* @__PURE__ */ React.createElement("article", { className: "testing-note", key: title }, /* @__PURE__ */ React.createElement("div", { className: `metric-icon ${color}` }, /* @__PURE__ */ React.createElement(Icon, { size: 18 })), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h4", null, title), /* @__PURE__ */ React.createElement("p", null, method), /* @__PURE__ */ React.createElement("small", null, /* @__PURE__ */ React.createElement("b", null, "Interpretation:"), " ", meaning))))));
}
function MatrixCard({ title, matrix, reference }) {
  if (!matrix) return null;
  const rows = [["TN", matrix[0][0], "Actual normal, predicted normal"], ["FP", matrix[0][1], "Actual normal, predicted positive"], ["FN", matrix[1][0], "Actual positive, predicted normal"], ["TP", matrix[1][1], "Actual positive, predicted positive"]];
  return /* @__PURE__ */ React.createElement(Card, { title }, /* @__PURE__ */ React.createElement("div", { className: "table-wrap" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Component"), /* @__PURE__ */ React.createElement("th", null, "Value"), /* @__PURE__ */ React.createElement("th", null, "Meaning"))), /* @__PURE__ */ React.createElement("tbody", null, rows.map(([kind, value, meaning]) => /* @__PURE__ */ React.createElement("tr", { key: kind }, /* @__PURE__ */ React.createElement("th", null, kind), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, value)), /* @__PURE__ */ React.createElement("td", null, meaning)))))), /* @__PURE__ */ React.createElement("small", { className: "matrix-reference" }, reference));
}
function ContactCard() {
  return /* @__PURE__ */ React.createElement("section", { className: "contact-card", "aria-label": "Contact person" }, /* @__PURE__ */ React.createElement("div", { className: "contact-avatar" }, /* @__PURE__ */ React.createElement("span", null, "RR"), /* @__PURE__ */ React.createElement("img", { src: "./ryan-photo.jpg", alt: "Ryan Ramadhani Handono", onError: (e) => {
    e.currentTarget.style.display = "none";
  } })), /* @__PURE__ */ React.createElement("div", { className: "contact-details" }, /* @__PURE__ */ React.createElement("small", null, "CONTACT PERSON"), /* @__PURE__ */ React.createElement("b", null, "Ryan Ramadhani Handono"), /* @__PURE__ */ React.createElement("a", { href: "https://wa.me/6288224112026", target: "_blank", rel: "noreferrer" }, "+62 882 2411 2026")));
}
function Dashboard({ unit, setUnit, units, role, setPage }) {
  const [summary, setSummary] = useState(null);
  const [trends, setTrends] = useState(null);
  const [model, setModel] = useState(null);
  const [anomalyData, setAnomalyData] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [dataErrors, setDataErrors] = useState({});
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const query = unit ? `?unit=${encodeURIComponent(unit)}` : "";
    setLoading(true);
    setSummary(null);
    setTrends(null);
    setModel(null);
    setAnomalyData(null);
    setRequests([]);
    setSummaryError("");
    setDataErrors({});
    const loadOptional = (key, path, options, setValue) => {
      api(path, options).then((value) => {
        if (!cancelled) setValue(value);
      }).catch((error) => {
        if (!cancelled) setDataErrors((current) => ({ ...current, [key]: error.message }));
      });
    };
    api(`/api/summary${query}`).then((value) => {
      if (!cancelled) setSummary(value);
    }).catch((error) => {
      if (!cancelled) setSummaryError(error.message);
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    loadOptional("trends", `/api/trends${query}`, {}, (value) => {
      if (!Array.isArray(value?.labels) || !Array.isArray(value.usage) || !Array.isArray(value.damage)) throw new Error("Invalid trend response");
      setTrends(value);
    });
    loadOptional("model", `/api/model${query}`, { method: "POST" }, setModel);
    loadOptional("anomaly", `/api/anomaly${query}`, { method: "POST" }, setAnomalyData);
    loadOptional("requests", "/api/requests", {}, (value) => {
      if (!Array.isArray(value?.requests)) throw new Error("Invalid requests response");
      setRequests(value.requests);
    });
    return () => {
      cancelled = true;
    };
  }, [unit, reload]);
  useEffect(() => {
    if (!summary || !trends?.labels?.length) return;
    let active = true;
    Plotly.newPlot("trendChart", [
      { x: trends.labels, y: trends.usage, type: "scatter", mode: "lines+markers", name: "Usage", line: { color: "#6366f1", width: 3, shape: "spline" }, marker: { size: 6, color: "#6366f1" }, fill: "tozeroy", fillcolor: "rgba(99,102,241,.075)", hovertemplate: "%{x}<br>Usage: %{y:,.0f}<extra></extra>" },
      { x: trends.labels, y: trends.damage, type: "bar", name: "Breakdowns", yaxis: "y2", marker: { color: "#06b6d4", opacity: 0.82 }, width: 0.55, hovertemplate: "%{x}<br>Breakdowns: %{y:,.0f}<extra></extra>" }
    ], {
      margin: { l: 48, r: 48, t: 18, b: 42 },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      legend: { orientation: "h", y: 1.14, x: 0, font: { size: 11, color: "#667085" } },
      bargap: 0.3,
      xaxis: { gridcolor: "#eef2f7", linecolor: "#e7edf5", tickfont: { size: 10, color: "#8792a5" }, fixedrange: true },
      yaxis: { title: { text: "Usage", font: { size: 10, color: "#8792a5" } }, gridcolor: "#eef2f7", linecolor: "#e7edf5", tickfont: { size: 10, color: "#8792a5" }, fixedrange: true },
      yaxis2: { title: { text: "Breakdowns", font: { size: 10, color: "#8792a5" } }, overlaying: "y", side: "right", showgrid: false, tickfont: { size: 10, color: "#8792a5" }, fixedrange: true },
      font: { family: "DM Sans" },
      hoverlabel: { bgcolor: "#111827", bordercolor: "#111827", font: { color: "#fff" } },
      bargroupgap: 0.12
    }, { responsive: true, displayModeBar: false }).catch((error) => {
      if (active) setDataErrors((current) => ({ ...current, trends: error.message }));
    });
    return () => {
      active = false;
    };
  }, [summary, trends]);
  if (loading) return /* @__PURE__ */ React.createElement("div", { className: "loading", role: "status", "aria-live": "polite" }, "Loading dashboard...");
  if (summaryError) return /* @__PURE__ */ React.createElement("div", { className: "load-error", role: "alert" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Dashboard data could not be loaded"), /* @__PURE__ */ React.createElement("p", null, summaryError)), /* @__PURE__ */ React.createElement("button", { className: "btn secondary", onClick: () => setReload((value) => value + 1) }, "Try again"));
  if (!summary) return /* @__PURE__ */ React.createElement("div", { className: "load-error", role: "alert" }, /* @__PURE__ */ React.createElement("b", null, "No dashboard summary was returned."), /* @__PURE__ */ React.createElement("button", { className: "btn secondary", onClick: () => setReload((value) => value + 1) }, "Try again"));
  const openRequests = requests.filter((request) => request.status !== "Completed").length;
  const anomalyRate = summary.rows ? Math.round(summary.anomaly_rows / summary.rows * 100) : 0;
  const breakdownRate = Math.round((summary.breakdown_rate || 0) * 100);
  const errorLabels = { trends: "Trend chart", model: "Model metrics", anomaly: "Anomaly analysis", requests: "Requests" };
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title dashboard-hero" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "OPERATIONS & MAINTENANCE"), /* @__PURE__ */ React.createElement("h1", null, "Unit performance summary"), /* @__PURE__ */ React.createElement("p", null, "Data validation, anomaly detection, and maintenance decisions in one workflow.")), /* @__PURE__ */ React.createElement("div", { className: "hero-actions" }, /* @__PURE__ */ React.createElement("button", { className: "btn secondary", onClick: () => setPage("requests") }, /* @__PURE__ */ React.createElement(Bell, { size: 16 }), " Requests ", openRequests > 0 && /* @__PURE__ */ React.createElement("b", { className: "action-badge" }, openRequests)), role === "admin" && /* @__PURE__ */ React.createElement("button", { className: "btn primary", onClick: () => setPage("data") }, /* @__PURE__ */ React.createElement(Database, { size: 16 }), " Manage data"))), /* @__PURE__ */ React.createElement("div", { className: "workflow-strip" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "01"), /* @__PURE__ */ React.createElement("b", null, "Data validated"), /* @__PURE__ */ React.createElement("small", null, summary.rows, " rows ready for analysis")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "02"), /* @__PURE__ */ React.createElement("b", null, "Anomalies detected"), /* @__PURE__ */ React.createElement("small", null, summary.anomaly_rows, " signals to review")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "03"), /* @__PURE__ */ React.createElement("b", null, "Models evaluated"), /* @__PURE__ */ React.createElement("small", null, model?.metrics ? "2 models completed" : dataErrors.model ? "Unavailable" : "Processing...")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "04"), /* @__PURE__ */ React.createElement("b", null, "Actions tracked"), /* @__PURE__ */ React.createElement("small", null, openRequests, " open requests"))), /* @__PURE__ */ React.createElement("div", { className: "metrics" }, /* @__PURE__ */ React.createElement(Metric, { label: "Total data rows", value: summary.rows.toLocaleString("en-US"), sub: `${summary.units} registered units`, icon: Database, color: "blue" }), /* @__PURE__ */ React.createElement(Metric, { label: "Periods recorded", value: summary.periods, sub: "months/periods", icon: Activity, color: "orange" }), /* @__PURE__ */ React.createElement(Metric, { label: "Breakdowns recorded", value: summary.breakdown_rows, sub: "rows with breakdowns", icon: AlertTriangle, color: "red" }), /* @__PURE__ */ React.createElement(Metric, { label: "Anomalies detected", value: summary.anomaly_rows, sub: "based on current data", icon: Layers3, color: "purple" })), Object.entries(dataErrors).filter(([key]) => key !== "trends").map(([key, message]) => /* @__PURE__ */ React.createElement("div", { key, className: "notice error", role: "status" }, errorLabels[key] || "Dashboard section", " unavailable: ", message)), /* @__PURE__ */ React.createElement("div", { className: "dashboard-grid" }, /* @__PURE__ */ React.createElement(Card, { title: "Usage and breakdowns", className: "trend-card" }, /* @__PURE__ */ React.createElement("div", { id: "trendChart", style: { height: 330 } }, !trends?.labels?.length && /* @__PURE__ */ React.createElement("div", { className: "chart-state", role: "status" }, dataErrors.trends ? `Trend unavailable: ${dataErrors.trends}` : "Loading monthly trends..."))), /* @__PURE__ */ React.createElement(Card, { title: "Operational signals", className: "signals-card" }, /* @__PURE__ */ React.createElement("div", { className: "signal-list" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", { className: "signal-icon red" }, /* @__PURE__ */ React.createElement(AlertTriangle, { size: 16 })), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Breakdown risk"), /* @__PURE__ */ React.createElement("small", null, breakdownRate, "% of ", summary.scored_rows, " scored rows have a breakdown target")), /* @__PURE__ */ React.createElement("strong", null, breakdownRate, "%")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", { className: "signal-icon purple" }, /* @__PURE__ */ React.createElement(Layers3, { size: 16 })), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Anomaly ratio"), /* @__PURE__ */ React.createElement("small", null, anomalyRate, "% of the current dataset")), /* @__PURE__ */ React.createElement("strong", null, anomalyRate, "%")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", { className: "signal-icon blue" }, /* @__PURE__ */ React.createElement(CheckCircle2, { size: 16 })), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Data integrity"), /* @__PURE__ */ React.createElement("small", null, summary.imputed_rows, " rows contain imputed values")), /* @__PURE__ */ React.createElement("strong", null, summary.imputed_rows === 0 ? "OK" : "Review"))))), /* @__PURE__ */ React.createElement("div", { className: "dashboard-grid lower-grid" }, /* @__PURE__ */ React.createElement("div", { className: "info-grid" }, /* @__PURE__ */ React.createElement(MatrixCard, { title: "Confusion matrix \u2014 Random Forest", matrix: model?.metrics?.["Random Forest"]?.confusion_matrix, reference: "Reference: next-month breakdown target label." }), /* @__PURE__ */ React.createElement(MatrixCard, { title: "Confusion matrix \u2014 Isolation Forest", matrix: anomalyData?.confusion_matrix, reference: anomalyData?.matrix_reference || "Reference: is_anomaly label in the dataset." })), /* @__PURE__ */ React.createElement(Card, { title: "Request activity", className: "activity-card" }, /* @__PURE__ */ React.createElement("div", { className: "activity-list" }, requests.slice(0, 3).length ? requests.slice(0, 3).map((request) => /* @__PURE__ */ React.createElement("button", { key: request.id, onClick: () => setPage("requests") }, /* @__PURE__ */ React.createElement("span", { className: `activity-dot ${request.status === "Completed" ? "done" : request.status === "In progress" ? "process" : "new"}` }, request.status === "Completed" ? /* @__PURE__ */ React.createElement(CheckCircle2, { size: 14 }) : /* @__PURE__ */ React.createElement(Clock3, { size: 14 })), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, request.title), /* @__PURE__ */ React.createElement("small", null, "#", request.id, " \xB7 ", request.requester, " \xB7 ", request.status)), /* @__PURE__ */ React.createElement(ArrowRight, { size: 15 }))) : /* @__PURE__ */ React.createElement("div", { className: "empty-state" }, dataErrors.requests ? "Request activity is unavailable." : "No request activity yet.")))), /* @__PURE__ */ React.createElement(TestingNotes, null));
}
function RequestsPage({ unit, role }) {
  const [requests, setRequests] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [requester, setRequester] = useState("");
  const [msg, setMsg] = useState("");
  const load = () => api("/api/requests").then((data) => setRequests(data.requests)).catch((e) => setMsg(e.message));
  useEffect(() => {
    load();
  }, []);
  const submit = async () => {
    if (!title.trim() || !description.trim()) {
      setMsg("Title and description are required");
      return;
    }
    try {
      await api("/api/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, description, requester, unit }) });
      setTitle("");
      setDescription("");
      setRequester("");
      setMsg("Request submitted successfully");
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };
  const updateStatus = async (id, status) => {
    try {
      await api(`/api/requests/${id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };
  const statusLabel = (status) => status === "New" ? "new" : status === "In progress" ? "process" : "done";
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, role === "admin" ? "ADMIN / WORKFLOW" : "USER / REQUESTS"), /* @__PURE__ */ React.createElement("h1", null, role === "admin" ? "Manage requests" : "Submit a request"))), role === "user" && /* @__PURE__ */ React.createElement(Card, { title: "Request form" }, /* @__PURE__ */ React.createElement("div", { className: "request-form" }, /* @__PURE__ */ React.createElement("label", null, "Requester name", /* @__PURE__ */ React.createElement("input", { value: requester, onChange: (e) => setRequester(e.target.value), placeholder: "Your name" })), /* @__PURE__ */ React.createElement("label", null, "Related unit", /* @__PURE__ */ React.createElement("select", { value: unit, disabled: true }, /* @__PURE__ */ React.createElement("option", null, unit || "All units"))), /* @__PURE__ */ React.createElement("label", null, "Request title", /* @__PURE__ */ React.createElement("input", { value: title, onChange: (e) => setTitle(e.target.value), placeholder: "Example: Inspect unit ALAT-001" })), /* @__PURE__ */ React.createElement("label", { className: "request-description" }, "Description", /* @__PURE__ */ React.createElement("textarea", { value: description, onChange: (e) => setDescription(e.target.value), placeholder: "Describe the need or issue clearly", rows: "5" })), /* @__PURE__ */ React.createElement("button", { className: "btn primary request-submit", onClick: submit, disabled: API_READ_ONLY }, /* @__PURE__ */ React.createElement(Send, { size: 16 }), " Submit request")), API_READ_ONLY && /* @__PURE__ */ React.createElement("div", { className: "notice" }, "The connected public API is read-only; request submissions are disabled."), msg && /* @__PURE__ */ React.createElement("div", { className: "notice" }, msg)), /* @__PURE__ */ React.createElement(Card, { title: role === "admin" ? "Incoming requests" : "Request history" }, /* @__PURE__ */ React.createElement("div", { className: "table-wrap" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "ID"), /* @__PURE__ */ React.createElement("th", null, "Title"), /* @__PURE__ */ React.createElement("th", null, "Requester"), /* @__PURE__ */ React.createElement("th", null, "Unit"), /* @__PURE__ */ React.createElement("th", null, "Status"), role === "admin" && /* @__PURE__ */ React.createElement("th", null, "Action"))), /* @__PURE__ */ React.createElement("tbody", null, requests.map((r) => /* @__PURE__ */ React.createElement("tr", { key: r.id }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "#", r.id)), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, r.title), /* @__PURE__ */ React.createElement("small", { className: "request-description-cell" }, r.description)), /* @__PURE__ */ React.createElement("td", null, r.requester), /* @__PURE__ */ React.createElement("td", null, r.unit), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("span", { className: `status-pill ${statusLabel(r.status)}` }, r.status)), role === "admin" && /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("select", { className: "status-select", value: r.status, disabled: API_READ_ONLY, onChange: (e) => updateStatus(r.id, e.target.value) }, /* @__PURE__ */ React.createElement("option", null, "New"), /* @__PURE__ */ React.createElement("option", null, "In progress"), /* @__PURE__ */ React.createElement("option", null, "Completed")))))))), !requests.length && /* @__PURE__ */ React.createElement("div", { className: "empty-state" }, "No requests yet.")));
}
function ReportPage() {
  const [report, setReport] = useState(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    fetch("./report.json").then((r) => r.ok ? r.json() : null).then(setReport).catch(() => setReport(null));
  }, []);
  if (!report) return /* @__PURE__ */ React.createElement("div", { className: "loading" }, "Loading report...");
  const sectionIcons = { context: Database, method: Activity, model: BrainCircuit, interpretation: BarChart3, validation: ShieldCheck };
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title report-hero" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "ANALYTICAL REPORT"), /* @__PURE__ */ React.createElement("h1", null, report.title), /* @__PURE__ */ React.createElement("p", null, report.subtitle))), /* @__PURE__ */ React.createElement(Card, { title: "Executive summary", className: "report-abstract" }, /* @__PURE__ */ React.createElement("p", null, report.abstract)), /* @__PURE__ */ React.createElement("div", { className: "report-layout" }, /* @__PURE__ */ React.createElement("nav", { className: "report-tabs", "aria-label": "Report sections" }, report.sections.map((section, i) => {
    const Icon = sectionIcons[section.icon] || FileText;
    return /* @__PURE__ */ React.createElement("button", { key: section.title, className: active === i ? "active" : "", onClick: () => setActive(i) }, /* @__PURE__ */ React.createElement(Icon, { size: 16 }), /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement("small", null, section.eyebrow), /* @__PURE__ */ React.createElement("b", null, section.title)));
  })), /* @__PURE__ */ React.createElement(Card, { title: report.sections[active].title, className: "report-content" }, /* @__PURE__ */ React.createElement("div", { className: "report-section" }, /* @__PURE__ */ React.createElement("span", null, report.sections[active].eyebrow), report.sections[active].paragraphs.map((paragraph, i) => /* @__PURE__ */ React.createElement("p", { key: i }, paragraph))))));
}
function DataPage({ unit }) {
  const [rows, setRows] = useState([]);
  const [file, setFile] = useState(null);
  const [msg, setMsg] = useState("");
  const load = () => api("/api/data?limit=100" + (unit ? `&unit=${encodeURIComponent(unit)}` : "")).then(setRows);
  useEffect(() => {
    load();
  }, [unit]);
  const upload = async () => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    try {
      const r = await api("/api/upload", { method: "POST", body: fd });
      setMsg(`${r.rows} rows loaded successfully`);
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };
  const cols = rows[0] ? Object.keys(rows[0]) : [];
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "DATA MANAGEMENT"), /* @__PURE__ */ React.createElement("h1", null, "Dataset and preview")), /* @__PURE__ */ React.createElement("div", { className: "actions" }, /* @__PURE__ */ React.createElement("a", { className: "btn secondary", href: API_BASE_URL ? `${API_BASE_URL}/api/export` : STATIC_MODE ? "./dataset_final_lengkap.csv" : "/api/export" }, /* @__PURE__ */ React.createElement(Download, { size: 16 }), " Export"))), /* @__PURE__ */ React.createElement(Card, { title: "Upload CSV dataset" }, /* @__PURE__ */ React.createElement("div", { className: "upload-row" }, /* @__PURE__ */ React.createElement("label", { className: "drop" }, /* @__PURE__ */ React.createElement(Upload, { size: 22 }), /* @__PURE__ */ React.createElement("span", null, "Select CSV file"), /* @__PURE__ */ React.createElement("input", { type: "file", accept: ".csv", disabled: STATIC_MODE || API_READ_ONLY, onChange: (e) => setFile(e.target.files[0]) })), /* @__PURE__ */ React.createElement("b", null, STATIC_MODE ? "CSV upload is available on the FastAPI server" : API_READ_ONLY ? "Public API is read-only" : file?.name || "No file selected"), /* @__PURE__ */ React.createElement("button", { className: "btn primary", onClick: upload, disabled: STATIC_MODE || API_READ_ONLY || !file }, "Upload")), msg && /* @__PURE__ */ React.createElement("div", { className: "notice" }, msg)), /* @__PURE__ */ React.createElement(Card, { title: "Data preview", className: "table-card" }, /* @__PURE__ */ React.createElement("div", { className: "table-wrap" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, cols.slice(0, 10).map((c) => /* @__PURE__ */ React.createElement("th", { key: c }, c)))), /* @__PURE__ */ React.createElement("tbody", null, rows.slice(0, 30).map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, cols.slice(0, 10).map((c) => /* @__PURE__ */ React.createElement("td", { key: c }, String(r[c] ?? "").slice(0, 38))))))))));
}
function DataSheetPage() {
  const columns = [
    ["unit_code", "Required", "Unique unit/asset code, for example ALAT-001."],
    ["periode", "Optional", "Data period in YYYY-MM-01 format."],
    ["total_pakai", "Required", "Total unit usage for the period."],
    ["n_kerusakan", "Required", "Number of breakdowns during the period."],
    ["rata2_pakai_harian", "Optional", "Average daily usage."],
    ["std_pakai_harian", "Optional", "Standard deviation of daily usage."],
    ["n_hari_tercatat", "Optional", "Number of days with usage data."],
    ["n_hari_off", "Optional", "Number of days the unit was offline."],
    ["total_ritase", "Optional", "Total trips during the period."],
    ["total_tonase", "Optional", "Total tonnage during the period."],
    ["pct_hari_off", "Optional", "Offline-day percentage, for example 0.10 for 10%."],
    ["riwayat_kerusakan_3bln", "Optional", "Breakdown history for the previous three months."],
    ["deskripsi", "Optional", "Breakdown description or notes."]
  ];
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "DATA PREPARATION"), /* @__PURE__ */ React.createElement("h1", null, "Data Sheet"), /* @__PURE__ */ React.createElement("p", { className: "page-subtitle" }, "Prepare your data with the correct template before uploading it for analysis.")), /* @__PURE__ */ React.createElement("div", { className: "actions" }, /* @__PURE__ */ React.createElement("a", { className: "btn primary", href: "./data-sheet-template.csv", download: true }, /* @__PURE__ */ React.createElement(Download, { size: 16 }), " Download CSV template"))), /* @__PURE__ */ React.createElement("div", { className: "info-grid data-sheet-intro" }, /* @__PURE__ */ React.createElement(Card, { title: "How to use the template" }, /* @__PURE__ */ React.createElement("ol", { className: "data-sheet-steps" }, /* @__PURE__ */ React.createElement("li", null, "Download the CSV template."), /* @__PURE__ */ React.createElement("li", null, "Enter one row for each unit and period."), /* @__PURE__ */ React.createElement("li", null, "Do not change the column names in the first row."), /* @__PURE__ */ React.createElement("li", null, "Save the file as UTF-8 CSV, then upload it through the Data menu."))), /* @__PURE__ */ React.createElement(Card, { title: "Required columns" }, /* @__PURE__ */ React.createElement("p", { className: "data-sheet-copy" }, "Calculations can start with these three columns:"), /* @__PURE__ */ React.createElement("div", { className: "required-columns" }, /* @__PURE__ */ React.createElement("code", null, "unit_code"), /* @__PURE__ */ React.createElement("code", null, "total_pakai"), /* @__PURE__ */ React.createElement("code", null, "n_kerusakan")), /* @__PURE__ */ React.createElement("p", { className: "data-sheet-copy" }, "Other columns support trend analysis, anomaly detection, TF-IDF, and predictive modeling."))), /* @__PURE__ */ React.createElement(Card, { title: "Supported data structure", className: "table-card" }, /* @__PURE__ */ React.createElement("div", { className: "table-wrap" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Column name"), /* @__PURE__ */ React.createElement("th", null, "Status"), /* @__PURE__ */ React.createElement("th", null, "Description"))), /* @__PURE__ */ React.createElement("tbody", null, columns.map(([name, status, description]) => /* @__PURE__ */ React.createElement("tr", { key: name }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("code", null, name)), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("span", { className: `status-pill ${status === "Required" ? "baru" : "process"}` }, status)), /* @__PURE__ */ React.createElement("td", null, description))))))), /* @__PURE__ */ React.createElement("div", { className: "notice" }, "Use public or anonymized data. Do not include passwords, tokens, or operational information that should not be shared."));
}
function AnomalyPage({ unit }) {
  const [cont, setCont] = useState(0.08);
  const [data, setData] = useState(null);
  const run = () => api(`/api/anomaly?contamination=${cont}${unit ? `&unit=${encodeURIComponent(unit)}` : ""}`, { method: "POST" }).then(setData);
  useEffect(() => {
    run();
  }, [unit]);
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "DEVIATION DETECTION"), /* @__PURE__ */ React.createElement("h1", null, "Anomaly analysis")), /* @__PURE__ */ React.createElement("div", { className: "actions" }, /* @__PURE__ */ React.createElement("label", { className: "number" }, "Contamination ", /* @__PURE__ */ React.createElement("input", { type: "number", min: "0.01", max: "0.5", step: "0.01", value: cont, onChange: (e) => setCont(+e.target.value) })), /* @__PURE__ */ React.createElement("button", { className: "btn primary", onClick: run }, "Run again"))), /* @__PURE__ */ React.createElement("div", { className: "metrics" }, /* @__PURE__ */ React.createElement(Metric, { label: "Anomalies found", value: data?.count ?? 0, sub: "Isolation Forest", icon: AlertTriangle, color: "red" })), /* @__PURE__ */ React.createElement(Card, { title: "Anomaly list" }, /* @__PURE__ */ React.createElement("div", { className: "table-wrap" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Unit"), /* @__PURE__ */ React.createElement("th", null, "Period"), /* @__PURE__ */ React.createElement("th", null, "Usage"), /* @__PURE__ */ React.createElement("th", null, "Breakdowns"), /* @__PURE__ */ React.createElement("th", null, "Anomaly score"))), /* @__PURE__ */ React.createElement("tbody", null, data?.rows?.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, r.unit)), /* @__PURE__ */ React.createElement("td", null, r.periode), /* @__PURE__ */ React.createElement("td", null, r.usage), /* @__PURE__ */ React.createElement("td", null, r.damage), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("span", { className: "score" }, r.score.toFixed(4))))))))));
}
function TfidfPage({ unit }) {
  const [data, setData] = useState(null);
  const [limit, setLimit] = useState(12);
  const run = () => api(`/api/tfidf?top_n=20${unit ? `&unit=${encodeURIComponent(unit)}` : ""}`, { method: "POST" }).then(setData);
  useEffect(() => {
    run();
  }, [unit]);
  useEffect(() => {
    if (!data?.terms?.length) return;
    const terms = data.terms.slice(0, limit).slice().reverse();
    const labels = terms.map((x, i) => `${terms.length - i}. ${x.term}`);
    const scores = terms.map((x) => x.score);
    Plotly.newPlot("tfidfChart", [{
      x: scores,
      y: labels,
      type: "bar",
      orientation: "h",
      text: scores.map((x) => x.toFixed(3)),
      textposition: "outside",
      cliponaxis: false,
      hovertemplate: "<b>%{y}</b><br>TF-IDF weight: %{x:.4f}<extra></extra>",
      marker: { color: scores.map((_, i) => ["#19a7b5", "#2457d6", "#527cf0"][i % 3]), line: { width: 0 } }
    }], {
      margin: { l: window.innerWidth < 600 ? 150 : 190, r: 55, t: 18, b: 48 },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      yaxis: { autorange: true, automargin: true, showgrid: false, tickfont: { size: window.innerWidth < 600 ? 10 : 12, family: "DM Sans" }, color: "#27364d" },
      xaxis: { title: { text: "Higher weight means a more dominant term", font: { size: 11, color: "#758093" } }, rangemode: "tozero", gridcolor: "#edf0f5", zerolinecolor: "#d8e0ea", tickformat: ".2f" },
      font: { family: "DM Sans" },
      bargap: 0.32
    }, { responsive: true, displayModeBar: false, scrollZoom: false });
  }, [data, limit]);
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "NLP ANALYTICS"), /* @__PURE__ */ React.createElement("h1", null, "TF-IDF breakdown descriptions")), /* @__PURE__ */ React.createElement("div", { className: "actions" }, /* @__PURE__ */ React.createElement("label", { className: "number" }, "Term count ", /* @__PURE__ */ React.createElement("select", { value: limit, onChange: (e) => setLimit(+e.target.value) }, /* @__PURE__ */ React.createElement("option", { value: "8" }, "8"), /* @__PURE__ */ React.createElement("option", { value: "12" }, "12"), /* @__PURE__ */ React.createElement("option", { value: "20" }, "20"))), /* @__PURE__ */ React.createElement("button", { className: "btn primary", onClick: run }, "Recalculate"))), /* @__PURE__ */ React.createElement("div", { className: "metrics" }, /* @__PURE__ */ React.createElement(Metric, { label: "Text documents", value: data?.documents ?? 0, sub: "descriptions available", icon: BarChart3, color: "blue" })), /* @__PURE__ */ React.createElement(Card, { title: "Most dominant breakdown terms" }, /* @__PURE__ */ React.createElement("p", { className: "tfidf-description" }, "The longest bar represents the word or phrase that is most frequent and specific across the breakdown descriptions."), /* @__PURE__ */ React.createElement("div", { id: "tfidfChart", className: "tfidf-chart", style: { height: Math.max(430, limit * 34) } })));
}
function ModelPage({ unit }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const run = async () => {
    setLoading(true);
    try {
      setData(await api("/api/model" + (unit ? "?unit=" + encodeURIComponent(unit) : ""), { method: "POST" }));
    } catch (e) {
      setData({ error: e.message });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    run();
  }, [unit]);
  const matrix = data?.metrics?.["Random Forest"]?.confusion_matrix;
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "SUPERVISED LEARNING"), /* @__PURE__ */ React.createElement("h1", null, "Next-month breakdown prediction")), /* @__PURE__ */ React.createElement("button", { className: "btn primary", onClick: run, disabled: loading }, loading ? "Processing..." : "Train models")), data?.error && /* @__PURE__ */ React.createElement("div", { className: "notice error" }, data.error), data?.metrics && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "metrics" }, Object.entries(data.metrics).map(([name, m]) => /* @__PURE__ */ React.createElement(Metric, { key: name, label: name, value: `${(m.accuracy * 100).toFixed(1)}%`, sub: `F1 ${(m.f1 * 100).toFixed(1)}% \u2022 ROC-AUC ${m.roc_auc === null ? "N/A" : (m.roc_auc * 100).toFixed(1) + "%"}`, icon: BrainCircuit, color: name.includes("Forest") ? "orange" : "blue" }))), /* @__PURE__ */ React.createElement("div", { className: "notice" }, "Evaluation: ", data.split_method === "chronological_holdout" ? "chronological holdout" : "stratified random split", " - ", data.train_rows, " training rows - ", data.test_rows, " test rows - ", data.excluded_rows, " rows excluded for missing or invalid target labels or periods."), /* @__PURE__ */ React.createElement(Card, { title: "Detailed metrics" }, /* @__PURE__ */ React.createElement("div", { className: "table-wrap" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Model"), /* @__PURE__ */ React.createElement("th", null, "Accuracy"), /* @__PURE__ */ React.createElement("th", null, "Precision"), /* @__PURE__ */ React.createElement("th", null, "Recall"), /* @__PURE__ */ React.createElement("th", null, "F1-score"), /* @__PURE__ */ React.createElement("th", null, "ROC-AUC"))), /* @__PURE__ */ React.createElement("tbody", null, Object.entries(data.metrics).map(([name, m]) => /* @__PURE__ */ React.createElement("tr", { key: name }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, name)), /* @__PURE__ */ React.createElement("td", null, (m.accuracy * 100).toFixed(1), "%"), /* @__PURE__ */ React.createElement("td", null, (m.precision * 100).toFixed(1), "%"), /* @__PURE__ */ React.createElement("td", null, (m.recall * 100).toFixed(1), "%"), /* @__PURE__ */ React.createElement("td", null, (m.f1 * 100).toFixed(1), "%"), /* @__PURE__ */ React.createElement("td", null, m.roc_auc === null ? "N/A" : (m.roc_auc * 100).toFixed(1) + "%"))))))), matrix && /* @__PURE__ */ React.createElement(Card, { title: "Confusion matrix \u2014 Random Forest" }, /* @__PURE__ */ React.createElement("div", { className: "table-wrap" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null), /* @__PURE__ */ React.createElement("th", null, "Predicted normal"), /* @__PURE__ */ React.createElement("th", null, "Predicted breakdown"))), /* @__PURE__ */ React.createElement("tbody", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Actual normal"), /* @__PURE__ */ React.createElement("td", null, matrix[0][0]), /* @__PURE__ */ React.createElement("td", null, matrix[0][1])), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Actual breakdown"), /* @__PURE__ */ React.createElement("td", null, matrix[1][0]), /* @__PURE__ */ React.createElement("td", null, matrix[1][1]))))), /* @__PURE__ */ React.createElement("div", { className: "notice" }, "Rows show actual conditions, while columns show model predictions."))));
}
function App() {
  const [page, setPage] = useState("dashboard");
  const [unit, setUnit] = useState("");
  const [role, setRole] = useState(() => localStorage.getItem("portalRole") || "user");
  const [summary, setSummary] = useState(null);
  const [unitListError, setUnitListError] = useState("");
  const [unitsReload, setUnitsReload] = useState(0);
  useEffect(() => {
    let active = true;
    api("/api/summary").then((value) => {
      if (active) {
        setSummary(value);
        setUnitListError("");
      }
    }).catch((error) => {
      if (active) setUnitListError(error.message);
    });
    return () => {
      active = false;
    };
  }, [unitsReload]);
  useEffect(() => {
    localStorage.setItem("portalRole", role);
  }, [role]);
  const units = summary?.units_list || [];
  return /* @__PURE__ */ React.createElement("div", { className: "app" }, /* @__PURE__ */ React.createElement(Side, { page, setPage, role }), /* @__PURE__ */ React.createElement("main", null, /* @__PURE__ */ React.createElement(Header, { unit, setUnit, units, role, setRole }), unitListError && page !== "dashboard" && /* @__PURE__ */ React.createElement("div", { className: "global-load-error", role: "alert" }, "Unit filters could not be loaded: ", unitListError, /* @__PURE__ */ React.createElement("button", { className: "btn secondary", onClick: () => setUnitsReload((value) => value + 1) }, "Retry")), /* @__PURE__ */ React.createElement("div", { className: "content" }, page === "dashboard" && /* @__PURE__ */ React.createElement(Dashboard, { unit, setUnit, units, role, setPage }), " ", page === "datasheet" && /* @__PURE__ */ React.createElement(DataSheetPage, null), " ", page === "data" && role === "admin" && /* @__PURE__ */ React.createElement(DataPage, { unit }), " ", page === "cluster" && /* @__PURE__ */ React.createElement(ClusterPage, { unit }), " ", page === "anomaly" && /* @__PURE__ */ React.createElement(AnomalyPage, { unit }), " ", page === "tfidf" && /* @__PURE__ */ React.createElement(TfidfPage, { unit }), " ", page === "model" && /* @__PURE__ */ React.createElement(ModelPage, { unit }), " ", page === "report" && /* @__PURE__ */ React.createElement(ReportPage, null), " ", page === "requests" && /* @__PURE__ */ React.createElement(RequestsPage, { unit, role }))));
}
function ClusterPage({ unit }) {
  const [k, setK] = useState(3);
  const [data, setData] = useState(null);
  const run = () => api(`/api/kmeans?k=${k}${unit ? `&unit=${encodeURIComponent(unit)}` : ""}`, { method: "POST" }).then(setData).catch(() => setData(null));
  useEffect(() => {
    run();
  }, [unit]);
  useEffect(() => {
    if (!data?.points?.length) return;
    const before = data.points.map((p) => ({ x: p.usage, y: p.damage, text: `${p.unit} \u2022 ${p.periode}` }));
    const after = data.points.map((p) => ({ x: p.usage, y: p.damage, cluster: p.cluster, text: `${p.unit} \u2022 ${p.periode}` }));
    Plotly.newPlot("clusterBeforeChart", [{ x: before.map((p) => p.x), y: before.map((p) => p.y), mode: "markers", type: "scatter", marker: { color: "#6b7280", size: 9, opacity: 0.75 }, text: before.map((p) => p.text), hovertemplate: "%{text}<br>X: %{x}<br>Y: %{y}<extra></extra>" }], { margin: { l: 45, r: 20, t: 15, b: 45 }, paper_bgcolor: "transparent", plot_bgcolor: "transparent", xaxis: { title: "Usage", gridcolor: "#edf0f5" }, yaxis: { title: "Breakdowns", gridcolor: "#edf0f5" }, font: { family: "DM Sans" } }, { responsive: true, displayModeBar: false });
    Plotly.newPlot("clusterAfterChart", [{ x: after.map((p) => p.x), y: after.map((p) => p.y), mode: "markers", type: "scatter", marker: { color: after.map((p) => p.cluster), colorscale: "Portland", size: 10, opacity: 0.9 }, text: after.map((p) => p.text), hovertemplate: "%{text}<br>Cluster: %{marker.color}<extra></extra>" }], { margin: { l: 45, r: 20, t: 15, b: 45 }, paper_bgcolor: "transparent", plot_bgcolor: "transparent", xaxis: { title: "Usage", gridcolor: "#edf0f5" }, yaxis: { title: "Breakdowns", gridcolor: "#edf0f5" }, font: { family: "DM Sans" } }, { responsive: true, displayModeBar: false });
  }, [data]);
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-title" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("span", null, "SEGMENTATION / K-MEANS"), /* @__PURE__ */ React.createElement("h1", null, "Before & After K-Means")), /* @__PURE__ */ React.createElement("div", { className: "actions" }, /* @__PURE__ */ React.createElement("label", { className: "number" }, "Cluster ", /* @__PURE__ */ React.createElement("input", { type: "number", min: "2", max: "8", value: k, onChange: (e) => setK(Math.min(8, Math.max(2, Number(e.target.value) || 2))) })), /* @__PURE__ */ React.createElement("button", { className: "btn primary", onClick: run }, "Run"))), /* @__PURE__ */ React.createElement("div", { className: "cluster-comparison" }, /* @__PURE__ */ React.createElement(Card, { title: "Before K-Means" }, /* @__PURE__ */ React.createElement("div", { id: "clusterBeforeChart", style: { height: 360 } })), /* @__PURE__ */ React.createElement(Card, { title: "After K-Means" }, /* @__PURE__ */ React.createElement("div", { id: "clusterAfterChart", style: { height: 360 } }))), data && /* @__PURE__ */ React.createElement("div", { className: "info-grid" }, /* @__PURE__ */ React.createElement(Card, { title: "Cluster size" }, /* @__PURE__ */ React.createElement("div", { className: "cluster-sizes" }, data.sizes.map((n, i) => /* @__PURE__ */ React.createElement("div", { key: i }, /* @__PURE__ */ React.createElement("span", null, "Cluster ", i + 1), /* @__PURE__ */ React.createElement("strong", null, n))))), /* @__PURE__ */ React.createElement(Card, { title: "Configuration" }, /* @__PURE__ */ React.createElement("dl", null, /* @__PURE__ */ React.createElement("dt", null, "Features"), /* @__PURE__ */ React.createElement("dd", null, data.features.join(", ")), /* @__PURE__ */ React.createElement("dt", null, "Inertia"), /* @__PURE__ */ React.createElement("dd", null, data.inertia.toFixed(2))))));
}
createRoot(document.getElementById("root")).render(/* @__PURE__ */ React.createElement(App, null));
