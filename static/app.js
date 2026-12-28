import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, AlertTriangle, BarChart3, Database, FileSpreadsheet, Layers3, Upload, BrainCircuit, Download, Search, Menu, Gauge, ChevronDown, MessageSquare, ShieldCheck, UserRound, Send, Bell, ArrowRight, CheckCircle2, Clock3, BookOpen, FileText, ExternalLink } from 'lucide-react';

// Prevent delayed chart requests from drawing into a page that was unmounted.
const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const plotlyNewPlot = Plotly.newPlot.bind(Plotly);
const plotlyReact = Plotly.react.bind(Plotly);
Plotly.newPlot = (id, ...args) => {
 const element = document.getElementById(id);
 if (!element) return Promise.resolve();
 const [data, layout={}, config] = args;
 const animatedLayout = {
  ...layout,
  transition: prefersReducedMotion ? {duration:0} : {duration:650,easing:'cubic-in-out'}
 };
 return element.classList.contains('js-plotly-plot')
  ? plotlyReact(element,data,animatedLayout,config)
  : plotlyNewPlot(element,data,animatedLayout,config);
};

const API_BASE_URL = String(window.API_BASE_URL || '').replace(/\/+$/, '');
const API_READ_ONLY = Boolean(window.API_READ_ONLY);
const STATIC_MODE = !API_BASE_URL && (window.location.hostname.endsWith('github.io')||new URLSearchParams(window.location.search).has('pages'));

const api = async (path, options={}) => {
 if(API_BASE_URL){
  const r=await fetch(`${API_BASE_URL}${path}`,options);
  if(!r.ok){const error=await r.json().catch(()=>({}));throw new Error(error.detail||`Request failed (${r.status})`)}
  return r.json();
 }
 if(STATIC_MODE){
  const cleanPath=path.split('?')[0];
  const staticFiles={'/api/summary':'summary.json','/api/trends':'trends.json','/api/kmeans':'kmeans.json','/api/anomaly':'anomaly.json','/api/tfidf':'tfidf.json','/api/model':'model.json','/api/data':'data.json','/api/requests':'requests.json'};
  if(cleanPath==='/'||cleanPath==='/report.json'){
   const r=await fetch(cleanPath==='/'?'./index.html':'./report.json'); if(!r.ok) throw new Error('Resource unavailable'); return r.text();
  }
  if(cleanPath==='/api/requests'){
   const key='pagesRequests';
   const browserRequests=JSON.parse(localStorage.getItem(key)||'[]');
   if((options.method||'GET')==='POST'){
    const payload=JSON.parse(options.body||'{}');
    const request={id:browserRequests.length?Math.max(...browserRequests.map(r=>Number(r.id)||0))+1:1,title:payload.title,description:payload.description,requester:payload.requester||'User',unit:payload.unit||'-',status:'New',created_at:new Date().toISOString()};
    browserRequests.unshift(request); localStorage.setItem(key,JSON.stringify(browserRequests)); return request;
   }
   const r=await fetch('./static-data/requests.json');
   const base= r.ok ? (await r.json()).requests||[] : [];
   return {requests:[...browserRequests,...base]};
  }
  if(cleanPath.startsWith('/api/requests/')&&cleanPath.endsWith('/status')){
   const id=Number(cleanPath.split('/')[3]); const payload=JSON.parse(options.body||'{}'); const key='pagesRequests'; const requests=JSON.parse(localStorage.getItem(key)||'[]'); const request=requests.find(r=>r.id===id); if(!request) throw new Error('Request not found'); request.status=payload.status; localStorage.setItem(key,JSON.stringify(requests)); return request;
  }
  if(cleanPath==='/api/upload') throw new Error('CSV upload is available in the FastAPI server version');
    const params=new URLSearchParams(path.split('?')[1]||'');
    const requestedK=params.get('k');
    const selectedUnit=params.get('unit');
    const clusterCount=Math.min(8,Math.max(2,Number.parseInt(requestedK||'3',10)||3));
    const unitSuffix=selectedUnit?`-${encodeURIComponent(selectedUnit)}`:'';
    const perUnitFiles={'/api/summary':`summary${unitSuffix}.json`,'/api/trends':`trends${unitSuffix}.json`,'/api/anomaly':`anomaly${unitSuffix}.json`,'/api/tfidf':`tfidf${unitSuffix}.json`,'/api/model':`model${unitSuffix}.json`};
    const file=cleanPath==='/api/kmeans'?`kmeans-${clusterCount}${unitSuffix}.json`:selectedUnit&&perUnitFiles[cleanPath]?perUnitFiles[cleanPath]:staticFiles[cleanPath];
  if(file){const r=await fetch(`./static-data/${file}`); if(!r.ok) throw new Error('Static data unavailable'); const payload=await r.json(); if(cleanPath==='/api/data'&&Array.isArray(payload)){const filtered=selectedUnit?payload.filter(row=>String(row.unit_code)===selectedUnit):payload; const limit=Math.min(1000,Math.max(1,Number.parseInt(params.get('limit')||'100',10)||100)); return filtered.slice(0,limit);} return payload;}
  throw new Error('Static action unavailable');
 }
 const r=await fetch(path,options); if(!r.ok) throw new Error((await r.json()).detail||'An error occurred'); return r.json();
};

function Side({page,setPage,role}) {
 const items=[['dashboard','Overview',Activity],['datasheet','Data Sheet',FileSpreadsheet],...(role==='admin'?[['data','Data',Database]]:[]),['cluster','K-Means',Layers3],['anomaly','Anomalies',AlertTriangle],['tfidf','TF-IDF',BarChart3],['model','Modeling',BrainCircuit],['report','Report',BookOpen],['requests',role==='admin'?'Incoming requests':'Requests',MessageSquare]];
 return <aside className="sidebar"><div className="brand"><div className="brand-mark"><Gauge size={20}/></div><div><b>MechE x AI</b><span>Practical AI Literacy</span></div></div><div className="lab-badge">R&amp;D / INDUSTRIAL DIAGNOSTICS</div><nav>{items.map(([id,label,Icon])=><button key={id} className={page===id?'active':''} onClick={()=>setPage(id)}><Icon size={18}/><span>{label}</span></button>)}</nav><div className="sidebar-contact"><ContactCard/></div></aside>
}

function Header({unit,setUnit,units,role,setRole}) {
 const [unitQuery,setUnitQuery]=useState(unit);
 useEffect(()=>setUnitQuery(unit),[unit]);
 const searchUnit=value=>{
  setUnitQuery(value);
  const query=value.trim().toLocaleLowerCase();
  const match=units.find(item=>item.toLocaleLowerCase()===query);
  if(match)setUnit(match);
  else if(!query)setUnit('');
 };
 return <header className="topbar"><button className="menu" aria-label="Open navigation"><Menu size={20}/></button><div className="breadcrumb">Analytics <span>/</span> Dashboard</div><div className="filters"><div className="role-switch" aria-label="Role selection"><button className={role==='user'?'active':''} onClick={()=>setRole('user')}><UserRound size={14}/> User</button><button className={role==='admin'?'active':''} onClick={()=>setRole('admin')}><ShieldCheck size={14}/> Admin</button></div><div className="search"><Search size={16}/><input aria-label="Search unit" list="unit-search-options" value={unitQuery} placeholder="Search unit..." onChange={event=>searchUnit(event.target.value)} onBlur={()=>{if(unitQuery.trim()&&!units.some(item=>item.toLocaleLowerCase()===unitQuery.trim().toLocaleLowerCase()))setUnitQuery(unit)}}/><datalist id="unit-search-options">{units.map(item=><option key={item} value={item}/>)}</datalist></div><label className="select"><ChevronDown size={14}/><select aria-label="Filter by unit" value={unit} onChange={event=>setUnit(event.target.value)}><option value="">All units</option>{units.map(item=><option key={item} value={item}>{item}</option>)}</select></label></div></header>
}

function Metric({label,value,sub,icon:Icon,color}) { return <div className="metric"><div className={`metric-icon ${color}`}><Icon size={19}/></div><div><span>{label}</span><strong>{value}</strong><small>{sub}</small></div></div> }

function Card({title,action,children,className=''}) { return <section className={`card ${className}`}><div className="card-head"><h3>{title}</h3>{action}</div>{children}</section> }

function TestingNotes() {
 const notes=[
  ['Data validation','Ensures the dataset has a valid structure, period, unit, and numeric values.','The row and unit counts show how much data the system successfully loaded.',Database,'blue'],
  ['K-Means test','Groups units by usage patterns and breakdown counts. The K value can be changed in the K-Means menu.','Clusters help distinguish units with similar operating characteristics.',Layers3,'purple'],
  ['Anomaly test','Isolation Forest identifies data patterns that differ from normal behavior.','A higher anomaly score means the record requires closer inspection.',AlertTriangle,'red'],
  ['TF-IDF test','Measures words or phrases that best represent breakdown descriptions.','The longest TF-IDF bar represents the most dominant breakdown term.',BarChart3,'orange'],
  ['Model test','Compares Random Forest and Logistic Regression to predict next-month breakdowns.','Accuracy, precision, recall, F1-score, and ROC-AUC evaluate model performance.',BrainCircuit,'blue']
 ];
 return <Card title="Test notes" className="testing-card"><p className="testing-intro">This section explains the purpose of each analysis and how to read the results.</p><div className="testing-grid">{notes.map(([title,method,meaning,Icon,color])=><article className="testing-note" key={title}><div className={`metric-icon ${color}`}><Icon size={18}/></div><div><h4>{title}</h4><p>{method}</p><small><b>Interpretation:</b> {meaning}</small></div></article>)}</div></Card>
}

function MatrixCard({title,matrix,reference}) { if(!matrix) return null; const rows=[['TN',matrix[0][0],'Actual normal, predicted normal'],['FP',matrix[0][1],'Actual normal, predicted positive'],['FN',matrix[1][0],'Actual positive, predicted normal'],['TP',matrix[1][1],'Actual positive, predicted positive']]; return <Card title={title}><div className="table-wrap"><table><thead><tr><th>Component</th><th>Value</th><th>Meaning</th></tr></thead><tbody>{rows.map(([kind,value,meaning])=><tr key={kind}><th>{kind}</th><td><b>{value}</b></td><td>{meaning}</td></tr>)}</tbody></table></div><small className="matrix-reference">{reference}</small></Card> }

function ContactCard() {
 return <section className="contact-card" aria-label="Contact person"><div className="contact-avatar"><span>RR</span><img src="./ryan-photo.jpg" alt="Ryan Ramadhani Handono" onError={e=>{e.currentTarget.style.display='none'}}/></div><div className="contact-details"><small>CONTACT PERSON</small><b>Ryan Ramadhani Handono</b><a href="https://wa.me/6288224112026" target="_blank" rel="noreferrer">+62 882 2411 2026</a></div></section>
}

function Dashboard({unit,setUnit,units,role,setPage}) {
 const [summary,setSummary]=useState(null);
 const [trends,setTrends]=useState(null);
 const [model,setModel]=useState(null);
 const [anomalyData,setAnomalyData]=useState(null);
 const [requests,setRequests]=useState([]);
 const [loading,setLoading]=useState(true);
 const [summaryError,setSummaryError]=useState('');
 const [dataErrors,setDataErrors]=useState({});
 const [reload,setReload]=useState(0);

 useEffect(()=>{
  let cancelled=false;
  const query=unit?`?unit=${encodeURIComponent(unit)}`:'';
  setLoading(true);
  setSummary(null);
  setTrends(null);
  setModel(null);
  setAnomalyData(null);
  setRequests([]);
  setSummaryError('');
  setDataErrors({});

  const loadOptional=(key,path,options,setValue)=>{
   api(path,options).then(value=>{
    if(!cancelled)setValue(value);
   }).catch(error=>{
    if(!cancelled)setDataErrors(current=>({...current,[key]:error.message}));
   });
  };

  api(`/api/summary${query}`).then(value=>{
   if(!cancelled)setSummary(value);
  }).catch(error=>{
   if(!cancelled)setSummaryError(error.message);
  }).finally(()=>{
   if(!cancelled)setLoading(false);
  });
  loadOptional('trends',`/api/trends${query}`,{},value=>{
   if(!Array.isArray(value?.labels)||!Array.isArray(value.usage)||!Array.isArray(value.damage))throw new Error('Invalid trend response');
   setTrends(value);
  });
  loadOptional('model',`/api/model${query}`,{method:'POST'},setModel);
  loadOptional('anomaly',`/api/anomaly${query}`,{method:'POST'},setAnomalyData);
  loadOptional('requests','/api/requests',{},value=>{
   if(!Array.isArray(value?.requests))throw new Error('Invalid requests response');
   setRequests(value.requests);
  });

  return ()=>{cancelled=true};
 },[unit,reload]);

 useEffect(()=>{
  if(!summary||!trends?.labels?.length)return;
  let active=true;
  Plotly.newPlot('trendChart',[
   {x:trends.labels,y:trends.usage,type:'scatter',mode:'lines+markers',name:'Usage',line:{color:'#6366f1',width:3,shape:'spline'},marker:{size:6,color:'#6366f1'},fill:'tozeroy',fillcolor:'rgba(99,102,241,.075)',hovertemplate:'%{x}<br>Usage: %{y:,.0f}<extra></extra>'},
   {x:trends.labels,y:trends.damage,type:'bar',name:'Breakdowns',yaxis:'y2',marker:{color:'#06b6d4',opacity:.82},width:.55,hovertemplate:'%{x}<br>Breakdowns: %{y:,.0f}<extra></extra>'}
  ],{
   margin:{l:48,r:48,t:18,b:42},paper_bgcolor:'transparent',plot_bgcolor:'transparent',
   legend:{orientation:'h',y:1.14,x:0,font:{size:11,color:'#667085'}},bargap:.3,
   xaxis:{gridcolor:'#eef2f7',linecolor:'#e7edf5',tickfont:{size:10,color:'#8792a5'},fixedrange:true},
   yaxis:{title:{text:'Usage',font:{size:10,color:'#8792a5'}},gridcolor:'#eef2f7',linecolor:'#e7edf5',tickfont:{size:10,color:'#8792a5'},fixedrange:true},
   yaxis2:{title:{text:'Breakdowns',font:{size:10,color:'#8792a5'}},overlaying:'y',side:'right',showgrid:false,tickfont:{size:10,color:'#8792a5'},fixedrange:true},
   font:{family:'DM Sans'},hoverlabel:{bgcolor:'#111827',bordercolor:'#111827',font:{color:'#fff'}},bargroupgap:.12
  },{responsive:true,displayModeBar:false}).catch(error=>{
   if(active)setDataErrors(current=>({...current,trends:error.message}));
  });
  return ()=>{active=false};
 },[summary,trends]);

 if(loading)return <div className="loading" role="status" aria-live="polite">Loading dashboard...</div>;
 if(summaryError)return <div className="load-error" role="alert"><div><b>Dashboard data could not be loaded</b><p>{summaryError}</p></div><button className="btn secondary" onClick={()=>setReload(value=>value+1)}>Try again</button></div>;
 if(!summary)return <div className="load-error" role="alert"><b>No dashboard summary was returned.</b><button className="btn secondary" onClick={()=>setReload(value=>value+1)}>Try again</button></div>;

 const openRequests=requests.filter(request=>request.status!=='Completed').length;
 const anomalyRate=summary.rows?Math.round(summary.anomaly_rows/summary.rows*100):0;
 const breakdownRate=Math.round((summary.breakdown_rate||0)*100);
 const errorLabels={trends:'Trend chart',model:'Model metrics',anomaly:'Anomaly analysis',requests:'Requests'};

 return <>
  <div className="page-title dashboard-hero"><div><span>OPERATIONS &amp; MAINTENANCE</span><h1>Unit performance summary</h1><p>Data validation, anomaly detection, and maintenance decisions in one workflow.</p></div><div className="hero-actions"><button className="btn secondary" onClick={()=>setPage('requests')}><Bell size={16}/> Requests {openRequests>0&&<b className="action-badge">{openRequests}</b>}</button>{role==='admin'&&<button className="btn primary" onClick={()=>setPage('data')}><Database size={16}/> Manage data</button>}</div></div>
  <div className="workflow-strip"><div><span>01</span><b>Data validated</b><small>{summary.rows} rows ready for analysis</small></div><div><span>02</span><b>Anomalies detected</b><small>{summary.anomaly_rows} signals to review</small></div><div><span>03</span><b>Models evaluated</b><small>{model?.metrics?'2 models completed':dataErrors.model?'Unavailable':'Processing...'}</small></div><div><span>04</span><b>Actions tracked</b><small>{openRequests} open requests</small></div></div>
  <div className="metrics"><Metric label="Total data rows" value={summary.rows.toLocaleString('en-US')} sub={`${summary.units} registered units`} icon={Database} color="blue"/><Metric label="Periods recorded" value={summary.periods} sub="months/periods" icon={Activity} color="orange"/><Metric label="Breakdowns recorded" value={summary.breakdown_rows} sub="rows with breakdowns" icon={AlertTriangle} color="red"/><Metric label="Anomalies detected" value={summary.anomaly_rows} sub="based on current data" icon={Layers3} color="purple"/></div>
  {Object.entries(dataErrors).filter(([key])=>key!=='trends').map(([key,message])=><div key={key} className="notice error" role="status">{errorLabels[key]||'Dashboard section'} unavailable: {message}</div>)}
  <div className="dashboard-grid"><Card title="Usage and breakdowns" className="trend-card"><div id="trendChart" style={{height:330}}>{!trends?.labels?.length&&<div className="chart-state" role="status">{dataErrors.trends?`Trend unavailable: ${dataErrors.trends}`:'Loading monthly trends...'}</div>}</div></Card><Card title="Operational signals" className="signals-card"><div className="signal-list"><div><span className="signal-icon red"><AlertTriangle size={16}/></span><div><b>Breakdown risk</b><small>{breakdownRate}% of {summary.scored_rows} scored rows have a breakdown target</small></div><strong>{breakdownRate}%</strong></div><div><span className="signal-icon purple"><Layers3 size={16}/></span><div><b>Anomaly ratio</b><small>{anomalyRate}% of the current dataset</small></div><strong>{anomalyRate}%</strong></div><div><span className="signal-icon blue"><CheckCircle2 size={16}/></span><div><b>Data integrity</b><small>{summary.imputed_rows} rows contain imputed values</small></div><strong>{summary.imputed_rows===0?'OK':'Review'}</strong></div></div></Card></div>
  <div className="dashboard-grid lower-grid"><div className="info-grid"><MatrixCard title="Confusion matrix — Random Forest" matrix={model?.metrics?.['Random Forest']?.confusion_matrix} reference="Reference: next-month breakdown target label."/><MatrixCard title="Confusion matrix — Isolation Forest" matrix={anomalyData?.confusion_matrix} reference={anomalyData?.matrix_reference||'Reference: is_anomaly label in the dataset.'}/></div><Card title="Request activity" className="activity-card"><div className="activity-list">{requests.slice(0,3).length?requests.slice(0,3).map(request=><button key={request.id} onClick={()=>setPage('requests')}><span className={`activity-dot ${request.status==='Completed'?'done':request.status==='In progress'?'process':'new'}`}>{request.status==='Completed'?<CheckCircle2 size={14}/>:<Clock3 size={14}/>}</span><div><b>{request.title}</b><small>#{request.id} · {request.requester} · {request.status}</small></div><ArrowRight size={15}/></button>):<div className="empty-state">{dataErrors.requests?'Request activity is unavailable.':'No request activity yet.'}</div>}</div></Card></div>
  <TestingNotes/>
 </>;
}

function RequestsPage({unit,role}) {
 const [requests,setRequests]=useState([]); const [title,setTitle]=useState(''); const [description,setDescription]=useState(''); const [requester,setRequester]=useState(''); const [msg,setMsg]=useState('');
 const load=()=>api('/api/requests').then(data=>setRequests(data.requests)).catch(e=>setMsg(e.message));
 useEffect(()=>{load()},[]);
 const submit=async()=>{if(!title.trim()||!description.trim()){setMsg('Title and description are required');return}try{await api('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,description,requester,unit})});setTitle('');setDescription('');setRequester('');setMsg('Request submitted successfully');load()}catch(e){setMsg(e.message)}};
 const updateStatus=async(id,status)=>{try{await api(`/api/requests/${id}/status`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status})});load()}catch(e){setMsg(e.message)}};
 const statusLabel=status=>status==='New'?'new':status==='In progress'?'process':'done';
 return <><div className="page-title"><div><span>{role==='admin'?'ADMIN / WORKFLOW':'USER / REQUESTS'}</span><h1>{role==='admin'?'Manage requests':'Submit a request'}</h1></div></div>{role==='user'&&<Card title="Request form"><div className="request-form"><label>Requester name<input value={requester} onChange={e=>setRequester(e.target.value)} placeholder="Your name"/></label><label>Related unit<select value={unit} disabled><option>{unit||'All units'}</option></select></label><label>Request title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Example: Inspect unit ALAT-001"/></label><label className="request-description">Description<textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Describe the need or issue clearly" rows="5"/></label><button className="btn primary request-submit" onClick={submit} disabled={API_READ_ONLY}><Send size={16}/> Submit request</button></div>{API_READ_ONLY&&<div className="notice">The connected public API is read-only; request submissions are disabled.</div>}{msg&&<div className="notice">{msg}</div>}</Card>}<Card title={role==='admin'?'Incoming requests':'Request history'}><div className="table-wrap"><table><thead><tr><th>ID</th><th>Title</th><th>Requester</th><th>Unit</th><th>Status</th>{role==='admin'&&<th>Action</th>}</tr></thead><tbody>{requests.map(r=><tr key={r.id}><td><b>#{r.id}</b></td><td><b>{r.title}</b><small className="request-description-cell">{r.description}</small></td><td>{r.requester}</td><td>{r.unit}</td><td><span className={`status-pill ${statusLabel(r.status)}`}>{r.status}</span></td>{role==='admin'&&<td><select className="status-select" value={r.status} disabled={API_READ_ONLY} onChange={e=>updateStatus(r.id,e.target.value)}><option>New</option><option>In progress</option><option>Completed</option></select></td>}</tr>)}</tbody></table></div>{!requests.length&&<div className="empty-state">No requests yet.</div>}</Card></>
}

function ReportPage() {
 const [report,setReport]=useState(null);
 const [active,setActive]=useState(0);
 useEffect(()=>{fetch('./report.json').then(r=>r.ok?r.json():null).then(setReport).catch(()=>setReport(null))},[]);
 if(!report)return <div className="loading">Loading report...</div>;
 const sectionIcons={context:Database,method:Activity,model:BrainCircuit,interpretation:BarChart3,validation:ShieldCheck};
 return <>
  <div className="page-title report-hero"><div><span>ANALYTICAL REPORT</span><h1>{report.title}</h1><p>{report.subtitle}</p></div></div>
  <Card title="Executive summary" className="report-abstract"><p>{report.abstract}</p></Card>
  <div className="report-layout"><nav className="report-tabs" aria-label="Report sections">{report.sections.map((section,i)=>{const Icon=sectionIcons[section.icon]||FileText;return <button key={section.title} className={active===i?'active':''} onClick={()=>setActive(i)}><Icon size={16}/><span><small>{section.eyebrow}</small><b>{section.title}</b></span></button>})}</nav><Card title={report.sections[active].title} className="report-content"><div className="report-section"><span>{report.sections[active].eyebrow}</span>{report.sections[active].paragraphs.map((paragraph,i)=><p key={i}>{paragraph}</p>)}</div></Card></div>
 </>
}

function DataPage({unit}) {
 const [rows,setRows]=useState([]); const [file,setFile]=useState(null); const [msg,setMsg]=useState('');
 const load=()=>api('/api/data?limit=100'+(unit?`&unit=${encodeURIComponent(unit)}`:'')).then(setRows);
 useEffect(()=>{ load(); },[unit]);
 const upload=async()=>{if(!file)return;const fd=new FormData();fd.append('file',file);try{const r=await api('/api/upload',{method:'POST',body:fd});setMsg(`${r.rows} rows loaded successfully`);load()}catch(e){setMsg(e.message)}};
 const cols=rows[0]?Object.keys(rows[0]):[];
 return <><div className="page-title"><div><span>DATA MANAGEMENT</span><h1>Dataset and preview</h1></div><div className="actions"><a className="btn secondary" href={API_BASE_URL?`${API_BASE_URL}/api/export`:STATIC_MODE?'./dataset_final_lengkap.csv':'/api/export'}><Download size={16}/> Export</a></div></div><Card title="Upload CSV dataset"><div className="upload-row"><label className="drop"><Upload size={22}/><span>Select CSV file</span><input type="file" accept=".csv" disabled={STATIC_MODE||API_READ_ONLY} onChange={e=>setFile(e.target.files[0])}/></label><b>{STATIC_MODE?'CSV upload is available on the FastAPI server':API_READ_ONLY?'Public API is read-only':(file?.name||'No file selected')}</b><button className="btn primary" onClick={upload} disabled={STATIC_MODE||API_READ_ONLY||!file}>Upload</button></div>{msg&&<div className="notice">{msg}</div>}</Card><Card title="Data preview" className="table-card"><div className="table-wrap"><table><thead><tr>{cols.slice(0,10).map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{rows.slice(0,30).map((r,i)=><tr key={i}>{cols.slice(0,10).map(c=><td key={c}>{String(r[c]??'').slice(0,38)}</td>)}</tr>)}</tbody></table></div></Card></>
}

function DataSheetPage() {
 const columns=[
  ['unit_code','Required','Unique unit/asset code, for example ALAT-001.'],
  ['periode','Optional','Data period in YYYY-MM-01 format.'],
  ['total_pakai','Required','Total unit usage for the period.'],
  ['n_kerusakan','Required','Number of breakdowns during the period.'],
  ['rata2_pakai_harian','Optional','Average daily usage.'],
  ['std_pakai_harian','Optional','Standard deviation of daily usage.'],
  ['n_hari_tercatat','Optional','Number of days with usage data.'],
  ['n_hari_off','Optional','Number of days the unit was offline.'],
  ['total_ritase','Optional','Total trips during the period.'],
  ['total_tonase','Optional','Total tonnage during the period.'],
  ['pct_hari_off','Optional','Offline-day percentage, for example 0.10 for 10%.'],
  ['riwayat_kerusakan_3bln','Optional','Breakdown history for the previous three months.'],
  ['deskripsi','Optional','Breakdown description or notes.']
 ];
 return <><div className="page-title"><div><span>DATA PREPARATION</span><h1>Data Sheet</h1><p className="page-subtitle">Prepare your data with the correct template before uploading it for analysis.</p></div><div className="actions"><a className="btn primary" href="./data-sheet-template.csv" download><Download size={16}/> Download CSV template</a></div></div><div className="info-grid data-sheet-intro"><Card title="How to use the template"><ol className="data-sheet-steps"><li>Download the CSV template.</li><li>Enter one row for each unit and period.</li><li>Do not change the column names in the first row.</li><li>Save the file as UTF-8 CSV, then upload it through the Data menu.</li></ol></Card><Card title="Required columns"><p className="data-sheet-copy">Calculations can start with these three columns:</p><div className="required-columns"><code>unit_code</code><code>total_pakai</code><code>n_kerusakan</code></div><p className="data-sheet-copy">Other columns support trend analysis, anomaly detection, TF-IDF, and predictive modeling.</p></Card></div><Card title="Supported data structure" className="table-card"><div className="table-wrap"><table><thead><tr><th>Column name</th><th>Status</th><th>Description</th></tr></thead><tbody>{columns.map(([name,status,description])=><tr key={name}><td><code>{name}</code></td><td><span className={`status-pill ${status==='Required'?'baru':'process'}`}>{status}</span></td><td>{description}</td></tr>)}</tbody></table></div></Card><div className="notice">Use public or anonymized data. Do not include passwords, tokens, or operational information that should not be shared.</div></>
}

function ClusterPageLegacy({unit}) { const [k,setK]=useState(3); const [data,setData]=useState(null); const run=()=>api(`/api/kmeans?k=${k}${unit?`&unit=${encodeURIComponent(unit)}`:''}`, {method:'POST'}).catch(()=>null).then(setData);useEffect(()=>{run()},[unit]);useEffect(()=>{if(data?.points?.length){Plotly.newPlot('clusterChart',[{x:data.points.map(p=>p.usage),y:data.points.map(p=>p.damage),mode:'markers',type:'scatter',marker:{color:data.points.map(p=>p.cluster),colorscale:'Portland',size:9,opacity:.82},text:data.points.map(p=>`${p.unit} • ${p.periode}`),hovertemplate:'%{text}<br>Usage: %{x}<br>Breakdowns: %{y}<extra></extra>'}],{margin:{l:45,r:20,t:15,b:45},paper_bgcolor:'transparent',plot_bgcolor:'transparent',xaxis:{title:'Usage',gridcolor:'#edf0f5'},yaxis:{title:'Breakdown count',gridcolor:'#edf0f5'},font:{family:'DM Sans'}},{responsive:true,displayModeBar:false})}},[data]);return <><div className="page-title"><div><span>SEGMENTATION</span><h1>K-Means clustering</h1></div><div className="actions"><label className="number">Cluster <input type="number" min="2" max="8" value={k} onChange={e=>setK(+e.target.value)}/></label><button className="btn primary" onClick={run}>Run</button></div></div><Card title="Cluster distribution"><div id="clusterChart" style={{height:390}}/></Card>{data&&<div className="info-grid"><Card title="Cluster size"><div className="cluster-sizes">{data.sizes.map((n,i)=><div key={i}><span>Cluster {i+1}</span><strong>{n}</strong></div>)}</div></Card><Card title="Configuration"><dl><dt>Features</dt><dd>{data.features.join(', ')}</dd><dt>Inertia</dt><dd>{data.inertia.toFixed(2)}</dd></dl></Card></div>}</> }

function AnomalyPage({unit}) {const [cont,setCont]=useState(.08);const [data,setData]=useState(null);const run=()=>api(`/api/anomaly?contamination=${cont}${unit?`&unit=${encodeURIComponent(unit)}`:''}`,{method:'POST'}).then(setData);useEffect(()=>{run()},[unit]);return <><div className="page-title"><div><span>DEVIATION DETECTION</span><h1>Anomaly analysis</h1></div><div className="actions"><label className="number">Contamination <input type="number" min="0.01" max="0.5" step="0.01" value={cont} onChange={e=>setCont(+e.target.value)}/></label><button className="btn primary" onClick={run}>Run again</button></div></div><div className="metrics"><Metric label="Anomalies found" value={data?.count??0} sub="Isolation Forest" icon={AlertTriangle} color="red"/></div><Card title="Anomaly list"><div className="table-wrap"><table><thead><tr><th>Unit</th><th>Period</th><th>Usage</th><th>Breakdowns</th><th>Anomaly score</th></tr></thead><tbody>{data?.rows?.map((r,i)=><tr key={i}><td><b>{r.unit}</b></td><td>{r.periode}</td><td>{r.usage}</td><td>{r.damage}</td><td><span className="score">{r.score.toFixed(4)}</span></td></tr>)}</tbody></table></div></Card></> }

function TfidfPage({unit}){
 const [data,setData]=useState(null);
 const [limit,setLimit]=useState(12);
 const run=()=>api(`/api/tfidf?top_n=20${unit?`&unit=${encodeURIComponent(unit)}`:''}`,{method:'POST'}).then(setData);
 useEffect(()=>{run()},[unit]);
 useEffect(()=>{
  if(!data?.terms?.length)return;
  const terms=data.terms.slice(0,limit).slice().reverse();
  const labels=terms.map((x,i)=>`${terms.length-i}. ${x.term}`);
  const scores=terms.map(x=>x.score);
  Plotly.newPlot('tfidfChart',[{
   x:scores,
   y:labels,
   type:'bar',
   orientation:'h',
   text:scores.map(x=>x.toFixed(3)),
   textposition:'outside',
   cliponaxis:false,
   hovertemplate:'<b>%{y}</b><br>TF-IDF weight: %{x:.4f}<extra></extra>',
   marker:{color:scores.map((_,i)=>['#19a7b5','#2457d6','#527cf0'][i%3]),line:{width:0}}
  }],{
   margin:{l:window.innerWidth<600?150:190,r:55,t:18,b:48},
   paper_bgcolor:'transparent',plot_bgcolor:'transparent',
   yaxis:{autorange:true,automargin:true,showgrid:false,tickfont:{size:window.innerWidth<600?10:12,family:'DM Sans'},color:'#27364d'},
   xaxis:{title:{text:'Higher weight means a more dominant term',font:{size:11,color:'#758093'}},rangemode:'tozero',gridcolor:'#edf0f5',zerolinecolor:'#d8e0ea',tickformat:'.2f'},
   font:{family:'DM Sans'},bargap:.32
  },{responsive:true,displayModeBar:false,scrollZoom:false});
 },[data,limit]);
 return <>
  <div className="page-title"><div><span>NLP ANALYTICS</span><h1>TF-IDF breakdown descriptions</h1></div><div className="actions"><label className="number">Term count <select value={limit} onChange={e=>setLimit(+e.target.value)}><option value="8">8</option><option value="12">12</option><option value="20">20</option></select></label><button className="btn primary" onClick={run}>Recalculate</button></div></div>
  <div className="metrics"><Metric label="Text documents" value={data?.documents??0} sub="descriptions available" icon={BarChart3} color="blue"/></div>
  <Card title="Most dominant breakdown terms"><p className="tfidf-description">The longest bar represents the word or phrase that is most frequent and specific across the breakdown descriptions.</p><div id="tfidfChart" className="tfidf-chart" style={{height:Math.max(430,limit*34)}}/></Card>
 </>
}

function ModelPage({unit}){const [data,setData]=useState(null);const [loading,setLoading]=useState(false);const run=async()=>{setLoading(true);try{setData(await api('/api/model'+(unit?'?unit='+encodeURIComponent(unit):''),{method:'POST'}))}catch(e){setData({error:e.message})}finally{setLoading(false)}};useEffect(()=>{run()},[unit]);const matrix=data?.metrics?.['Random Forest']?.confusion_matrix;return <><div className="page-title"><div><span>SUPERVISED LEARNING</span><h1>Next-month breakdown prediction</h1></div><button className="btn primary" onClick={run} disabled={loading}>{loading?'Processing...':'Train models'}</button></div>{data?.error&&<div className="notice error">{data.error}</div>}{data?.metrics&&<><div className="metrics">{Object.entries(data.metrics).map(([name,m])=><Metric key={name} label={name} value={`${(m.accuracy*100).toFixed(1)}%`} sub={`F1 ${(m.f1*100).toFixed(1)}% • ROC-AUC ${m.roc_auc===null?'N/A':(m.roc_auc*100).toFixed(1)+'%'}`} icon={BrainCircuit} color={name.includes('Forest')?'orange':'blue'}/>)}</div><div className="notice">Evaluation: {data.split_method==='chronological_holdout'?'chronological holdout':'stratified random split'} - {data.train_rows} training rows - {data.test_rows} test rows - {data.excluded_rows} rows excluded for missing or invalid target labels or periods.</div><Card title="Detailed metrics"><div className="table-wrap"><table><thead><tr><th>Model</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1-score</th><th>ROC-AUC</th></tr></thead><tbody>{Object.entries(data.metrics).map(([name,m])=><tr key={name}><td><b>{name}</b></td><td>{(m.accuracy*100).toFixed(1)}%</td><td>{(m.precision*100).toFixed(1)}%</td><td>{(m.recall*100).toFixed(1)}%</td><td>{(m.f1*100).toFixed(1)}%</td><td>{m.roc_auc===null?'N/A':(m.roc_auc*100).toFixed(1)+'%'}</td></tr>)}</tbody></table></div></Card>{matrix&&<Card title="Confusion matrix — Random Forest"><div className="table-wrap"><table><thead><tr><th></th><th>Predicted normal</th><th>Predicted breakdown</th></tr></thead><tbody><tr><th>Actual normal</th><td>{matrix[0][0]}</td><td>{matrix[0][1]}</td></tr><tr><th>Actual breakdown</th><td>{matrix[1][0]}</td><td>{matrix[1][1]}</td></tr></tbody></table></div><div className="notice">Rows show actual conditions, while columns show model predictions.</div></Card>}</>}</>}

function App(){
 const [page,setPage]=useState('dashboard');
 const [unit,setUnit]=useState('');
 const [role,setRole]=useState(()=>localStorage.getItem('portalRole')||'user');
 const [summary,setSummary]=useState(null);
 const [unitListError,setUnitListError]=useState('');
 const [unitsReload,setUnitsReload]=useState(0);
 useEffect(()=>{
  let active=true;
  api('/api/summary').then(value=>{
   if(active){setSummary(value);setUnitListError('');}
  }).catch(error=>{
   if(active)setUnitListError(error.message);
  });
  return ()=>{active=false};
 },[unitsReload]);
 useEffect(()=>{localStorage.setItem('portalRole',role)},[role]);
 const units=summary?.units_list||[];
 return <div className="app"><Side page={page} setPage={setPage} role={role}/><main><Header unit={unit} setUnit={setUnit} units={units} role={role} setRole={setRole}/>{unitListError&&page!=='dashboard'&&<div className="global-load-error" role="alert">Unit filters could not be loaded: {unitListError}<button className="btn secondary" onClick={()=>setUnitsReload(value=>value+1)}>Retry</button></div>}<div className="content">{page==='dashboard'&&<Dashboard unit={unit} setUnit={setUnit} units={units} role={role} setPage={setPage}/>} {page==='datasheet'&&<DataSheetPage/>} {page==='data'&&role==='admin'&&<DataPage unit={unit}/>} {page==='cluster'&&<ClusterPage unit={unit}/>} {page==='anomaly'&&<AnomalyPage unit={unit}/>} {page==='tfidf'&&<TfidfPage unit={unit}/>} {page==='model'&&<ModelPage unit={unit}/>} {page==='report'&&<ReportPage/>} {page==='requests'&&<RequestsPage unit={unit} role={role}/>}</div></main></div>;
}

function ClusterPage({unit}) { const [k,setK]=useState(3); const [data,setData]=useState(null); const run=()=>api(`/api/kmeans?k=${k}${unit?`&unit=${encodeURIComponent(unit)}`:''}`,{method:'POST'}).then(setData).catch(()=>setData(null)); useEffect(()=>{run()},[unit]); useEffect(()=>{if(!data?.points?.length)return; const before=data.points.map(p=>({x:p.usage,y:p.damage,text:`${p.unit} • ${p.periode}`})); const after=data.points.map(p=>({x:p.usage,y:p.damage,cluster:p.cluster,text:`${p.unit} • ${p.periode}`})); Plotly.newPlot('clusterBeforeChart',[{x:before.map(p=>p.x),y:before.map(p=>p.y),mode:'markers',type:'scatter',marker:{color:'#6b7280',size:9,opacity:.75},text:before.map(p=>p.text),hovertemplate:'%{text}<br>X: %{x}<br>Y: %{y}<extra></extra>'}],{margin:{l:45,r:20,t:15,b:45},paper_bgcolor:'transparent',plot_bgcolor:'transparent',xaxis:{title:'Usage',gridcolor:'#edf0f5'},yaxis:{title:'Breakdowns',gridcolor:'#edf0f5'},font:{family:'DM Sans'}},{responsive:true,displayModeBar:false}); Plotly.newPlot('clusterAfterChart',[{x:after.map(p=>p.x),y:after.map(p=>p.y),mode:'markers',type:'scatter',marker:{color:after.map(p=>p.cluster),colorscale:'Portland',size:10,opacity:.9},text:after.map(p=>p.text),hovertemplate:'%{text}<br>Cluster: %{marker.color}<extra></extra>'}],{margin:{l:45,r:20,t:15,b:45},paper_bgcolor:'transparent',plot_bgcolor:'transparent',xaxis:{title:'Usage',gridcolor:'#edf0f5'},yaxis:{title:'Breakdowns',gridcolor:'#edf0f5'},font:{family:'DM Sans'}},{responsive:true,displayModeBar:false})},[data]); return <><div className="page-title"><div><span>SEGMENTATION / K-MEANS</span><h1>Before &amp; After K-Means</h1></div><div className="actions"><label className="number">Cluster <input type="number" min="2" max="8" value={k} onChange={e=>setK(Math.min(8,Math.max(2,Number(e.target.value)||2)))}/></label><button className="btn primary" onClick={run}>Run</button></div></div><div className="cluster-comparison"><Card title="Before K-Means"><div id="clusterBeforeChart" style={{height:360}}/></Card><Card title="After K-Means"><div id="clusterAfterChart" style={{height:360}}/></Card></div>{data&&<div className="info-grid"><Card title="Cluster size"><div className="cluster-sizes">{data.sizes.map((n,i)=><div key={i}><span>Cluster {i+1}</span><strong>{n}</strong></div>)}</div></Card><Card title="Configuration"><dl><dt>Features</dt><dd>{data.features.join(', ')}</dd><dt>Inertia</dt><dd>{data.inertia.toFixed(2)}</dd></dl></Card></div>}</> }
createRoot(document.getElementById('root')).render(<App/>);
