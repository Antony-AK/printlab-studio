import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Package,
  PenTool,
  RefreshCw,
  ShieldAlert,
  User
} from 'lucide-react';
import api, { getApiBaseUrl } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { formatPaise } from '../utils/currency';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Package },
  { id: 'proofs', label: 'Proofs & Approvals', icon: ShieldAlert },
  { id: 'designs', label: 'Saved Designs', icon: PenTool },
  { id: 'csv', label: 'CSV Variable Data', icon: FileSpreadsheet },
  { id: 'profile', label: 'Profile', icon: User }
];

const PIPELINE_STAGES = ['QUOTE', 'ORDER', 'ARTWORK', 'PROOF', 'PRODUCTION', 'COMPLETED'];

function ProofPreviewImage({ proofId, versionNumber }) {
  const [src, setSrc] = useState(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('dh_access_token');
    fetch(`${getApiBaseUrl()}/proofs/${proofId}/preview`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => {
        if (!res.ok) throw new Error('Preview unavailable');
        return res.blob();
      })
      .then((blob) => {
        if (active) setSrc(URL.createObjectURL(blob));
      })
      .catch(() => {
        if (active) setErr(true);
      });
    return () => { active = false; };
  }, [proofId]);

  if (err) return <div className="p-4 bg-stone-warm border border-border text-xs font-mono text-zinc-500">Preview image unavailable</div>;
  if (!src) return <div className="h-44 bg-stone-warm animate-pulse border border-border rounded-sm" />;
  return (
    <div className="bg-stone-warm border border-border rounded-sm p-3 flex justify-center">
      <img src={src} alt={`Proof V${versionNumber}`} className="max-h-72 object-contain shadow-sm" />
    </div>
  );
}

export default function CustomerDashboardPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('overview');
  const [orders, setOrders] = useState([]);
  const [designs, setDesigns] = useState([]);
  const [products, setProducts] = useState([]);
  const [csvJobs, setCsvJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Proof modal/selection state
  const [selectedOrderProofs, setSelectedOrderProofs] = useState(null);
  const [revisionComment, setRevisionComment] = useState('');
  const [toast, setToast] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  // CSV wizard state
  const [csvProductId, setCsvProductId] = useState('');
  const [uploadedCsv, setUploadedCsv] = useState(null);
  const [csvMapping, setCsvMapping] = useState({ bib_number: '', athlete_name: '', category: '' });
  const [csvValidation, setCsvValidation] = useState(null);
  const [csvProcessing, setCsvProcessing] = useState(false);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    company: user?.company || ''
  });
  const [profileMsg, setProfileMsg] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [ordRes, desRes, prodRes, csvRes] = await Promise.all([
        api.get('/orders'),
        api.get('/designs'),
        api.get('/products'),
        api.get('/csv')
      ]);
      setOrders(ordRes.data.data || []);
      setDesigns(desRes.data.data || []);
      const prods = prodRes.data.data || [];
      setProducts(prods);
      const csvCapable = prods.find((p) => p.supports_csv) || prods[0];
      if (csvCapable && !csvProductId) setCsvProductId(csvCapable.id);
      setCsvJobs(csvRes.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDownloadInvoice = async (orderId, orderNumber) => {
    const token = localStorage.getItem('dh_access_token');
    const resp = await fetch(`${getApiBaseUrl()}/orders/${orderId}/invoice`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({}));
      showToast(errBody?.error?.message || 'Invoice is available after payment is verified.', 'error');
      return;
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `INV-${orderNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReorder = async (orderId) => {
    setBusyAction(true);
    try {
      const res = await api.post(`/orders/${orderId}/reorder`);
      await loadData();
      showToast(`Reorder ${res.data.data.order.order_number} created with live revalidated pricing!`);
    } catch (err) {
      showToast(err.response?.data?.error?.message || 'Reorder failed', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const openOrderProofs = async (order) => {
    const res = await api.get(`/orders/${order.id}/proofs`);
    setSelectedOrderProofs({ order, proofs: res.data.data || [] });
  };

  const handleApproveProof = async (proofId) => {
    setBusyAction(true);
    try {
      await api.post(`/proofs/${proofId}/approve`, { comment: 'Approved by customer for production' });
      if (selectedOrderProofs) await openOrderProofs(selectedOrderProofs.order);
      await loadData();
      showToast('Proof approved! Production files are now unlocked for manufacturing.');
    } catch (err) {
      showToast(err.response?.data?.error?.message || 'Proof approval failed', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRequestRevision = async (proofId) => {
    if (!revisionComment.trim()) {
      showToast('Please enter revision notes before submitting.', 'error');
      return;
    }
    setBusyAction(true);
    try {
      await api.post(`/proofs/${proofId}/request-revision`, { comment: revisionComment });
      setRevisionComment('');
      if (selectedOrderProofs) await openOrderProofs(selectedOrderProofs.order);
      await loadData();
      showToast('Revision request sent to prepress.');
    } catch (err) {
      showToast(err.response?.data?.error?.message || 'Failed to submit revision request', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCsvUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !csvProductId) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('productId', csvProductId);
    const res = await api.post('/csv/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    setUploadedCsv(res.data.data);
    setCsvValidation(null);
    const headers = res.data.data.headers || [];
    setCsvMapping({
      bib_number: headers[0] || '',
      athlete_name: headers[1] || '',
      category: headers[2] || ''
    });
  };

  const handleValidateCsv = async () => {
    if (!uploadedCsv) return;
    const res = await api.post(`/csv/${uploadedCsv.job.id}/validate`, {
      columnMapping: csvMapping,
      requiredFields: ['bib_number'],
      uniqueField: 'bib_number'
    });
    setCsvValidation(res.data.data);
  };

  const handleProcessCsv = async () => {
    if (!uploadedCsv) return;
    setCsvProcessing(true);
    try {
      await api.post(`/csv/${uploadedCsv.job.id}/process`);
      await loadData();
      showToast('Variable-data print files generated! Download your ZIP archive on the right.');
    } catch (err) {
      showToast(err.response?.data?.error?.message || 'CSV processing failed', 'error');
    } finally {
      setCsvProcessing(false);
    }
  };

  const handleDownloadCsvZip = async (jobId) => {
    const token = localStorage.getItem('dh_access_token');
    const resp = await fetch(`${getApiBaseUrl()}/csv/${jobId}/download`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `variable_data_${jobId.slice(0, 8)}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    await api.patch('/auth/me', profileForm);
    await refreshUser();
    setProfileMsg('Profile updated.');
  };

  const activeOrders = orders.filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.status));
  const pendingProofOrders = orders.filter((o) => (o.proofs || []).some((p) => p.status === 'pending'));
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-amber-600">Customer Workspace</span>
          <h1 className="text-3xl font-display font-bold mt-1">Welcome, {user?.full_name}</h1>
        </div>
        <Link to="/studio" className="btn-accent text-xs">
          <PenTool className="w-4 h-4" /> New Design in Studio
        </Link>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-4 mb-6">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-mono uppercase tracking-wider rounded-sm border transition-colors ${
                tab === t.id ? 'bg-ink text-stone-warm border-ink' : 'bg-surface text-ink border-border hover:border-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {toast && (
        <div
          className={`mb-6 p-3.5 rounded-sm border text-sm font-mono flex items-center justify-between ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-300 text-red-800'
              : 'bg-emerald-50 border-emerald-300 text-emerald-800'
          }`}
        >
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="text-xs underline ml-4">Dismiss</button>
        </div>
      )}

      {loading ? (
        <div className="font-mono text-sm text-zinc-500">Loading workspace...</div>
      ) : (
        <>
          {/* OVERVIEW & ORDERS */}
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="card-industrial p-5">
                  <div className="font-mono text-xs text-zinc-500 uppercase">Active Orders</div>
                  <div className="font-display text-3xl font-bold mt-1">{activeOrders.length}</div>
                </div>
                <div className="card-industrial p-5">
                  <div className="font-mono text-xs text-amber-600 uppercase">Pending Proof Approvals</div>
                  <div className="font-display text-3xl font-bold mt-1">{pendingProofOrders.length}</div>
                </div>
                <div className="card-industrial p-5">
                  <div className="font-mono text-xs text-zinc-500 uppercase">Completed Jobs</div>
                  <div className="font-display text-3xl font-bold mt-1">{completedOrders.length}</div>
                </div>
              </div>

              <div className="card-industrial overflow-x-auto">
                <div className="p-5 border-b border-border flex items-center justify-between">
                  <h2 className="font-display font-bold text-lg">Order History &amp; Tracking</h2>
                </div>
                {orders.length === 0 ? (
                  <div className="p-8 text-center text-sm text-zinc-500">No orders yet.</div>
                ) : (
                  <table className="w-full text-sm text-left">
                    <thead className="bg-stone-warm font-mono text-xs uppercase text-zinc-600 border-b border-border">
                      <tr>
                        <th className="px-5 py-3">Order</th>
                        <th className="px-5 py-3">Items</th>
                        <th className="px-5 py-3">Stage</th>
                        <th className="px-5 py-3">Total</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {orders.map((o) => (
                        <tr key={o.id} className="hover:bg-stone-warm/40">
                          <td className="px-5 py-4 font-mono font-medium">
                            {o.order_number}
                            <div className="text-[11px] text-zinc-500">{o.created_at.slice(0, 10)}</div>
                          </td>
                          <td className="px-5 py-4">
                            {(o.order_items || []).map((i) => `${i.product_name_snapshot} (${i.quantity})`).join(', ')}
                          </td>
                          <td className="px-5 py-4">
                            <span className="badge-stage bg-amber-50 border-amber-300 text-amber-800">{o.status}</span>
                            <div className="flex gap-0.5 mt-1.5 w-28">
                              {PIPELINE_STAGES.map((st, idx) => {
                                const currentIdx = PIPELINE_STAGES.indexOf(o.status);
                                return (
                                  <span
                                    key={st}
                                    title={st}
                                    className={`h-1 flex-1 rounded-full ${idx <= currentIdx ? 'bg-amber-600' : 'bg-zinc-200'}`}
                                  />
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-5 py-4 font-mono">{formatPaise(o.total_paise)}</td>
                          <td className="px-5 py-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              onClick={() => { setTab('proofs'); openOrderProofs(o); }}
                              className="btn-secondary py-1.5 px-2.5 text-xs"
                            >
                              Proofs
                            </button>
                            <button
                              onClick={() => handleDownloadInvoice(o.id, o.order_number)}
                              className="btn-secondary py-1.5 px-2.5 text-xs"
                              title="Download Invoice PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleReorder(o.id)}
                              className="btn-primary py-1.5 px-2.5 text-xs"
                              title="One-Click Reorder"
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Reorder
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* PROOFS & APPROVALS */}
          {tab === 'proofs' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-2">
                <h2 className="font-mono text-xs uppercase tracking-widest text-zinc-500 mb-3">Select Order</h2>
                {orders.map((o) => (
                  <button
                    key={o.id}
                    onClick={() => openOrderProofs(o)}
                    className={`w-full text-left p-4 rounded-sm border transition-colors ${
                      selectedOrderProofs?.order?.id === o.id ? 'bg-ink text-stone-warm border-ink' : 'bg-surface border-border hover:border-ink'
                    }`}
                  >
                    <div className="font-mono font-bold text-sm">{o.order_number}</div>
                    <div className="text-xs opacity-75 mt-1">Stage: {o.status} • {(o.proofs || []).length} proof(s)</div>
                  </button>
                ))}
              </div>

              <div className="lg:col-span-8">
                {!selectedOrderProofs ? (
                  <div className="card-industrial p-10 text-center text-sm text-zinc-500">
                    Select an order on the left to inspect proof versions and approval history.
                  </div>
                ) : selectedOrderProofs.proofs.length === 0 ? (
                  <div className="card-industrial p-10 text-center text-sm text-zinc-500">
                    No proofs uploaded yet for {selectedOrderProofs.order.order_number}. Prepress is preparing V1.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {selectedOrderProofs.proofs.map((proof) => (
                      <div key={proof.id} className="card-industrial p-6">
                        <div className="flex items-center justify-between mb-4">
                          <div>
                            <span className="font-mono font-bold text-lg">Proof Version V{proof.version_number}</span>
                            <div className="text-xs text-zinc-500">{proof.notes}</div>
                          </div>
                          <span className={`badge-stage ${
                            proof.status === 'approved' ? 'bg-emerald-50 border-emerald-300 text-emerald-800' :
                            proof.status === 'revision_requested' ? 'bg-red-50 border-red-300 text-red-800' :
                            'bg-amber-50 border-amber-300 text-amber-800'
                          }`}>
                            {proof.status}
                          </span>
                        </div>

                        <div className="mb-4">
                          <ProofPreviewImage proofId={proof.id} versionNumber={proof.version_number} />
                        </div>

                        {proof.status === 'pending' && (
                          <div className="mt-4 pt-4 border-t border-border space-y-3">
                            <div className="flex flex-wrap gap-3">
                              <button onClick={() => handleApproveProof(proof.id)} className="btn-accent text-xs">
                                <CheckCircle2 className="w-4 h-4" /> Approve V{proof.version_number} for Production
                              </button>
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={revisionComment}
                                onChange={(e) => setRevisionComment(e.target.value)}
                                placeholder="Describe requested changes..."
                                className="input-industrial text-xs"
                              />
                              <button onClick={() => handleRequestRevision(proof.id)} className="btn-secondary text-xs shrink-0">
                                Request Revision
                              </button>
                            </div>
                          </div>
                        )}

                        {proof.proof_approvals?.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-border text-xs font-mono text-zinc-600 space-y-1">
                            <div className="uppercase text-[10px] text-zinc-400">Immutable Approval Log</div>
                            {proof.proof_approvals.map((a) => (
                              <div key={a.id}>
                                [{a.created_at.slice(0, 16)}] <strong>{a.action}</strong> — {a.comment}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SAVED DESIGNS */}
          {tab === 'designs' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {designs.length === 0 ? (
                <div className="col-span-full card-industrial p-10 text-center text-sm text-zinc-500">
                  No saved designs yet. Open the Design Studio to create one.
                </div>
              ) : designs.map((d) => (
                <div key={d.id} className="card-industrial p-5 flex flex-col justify-between">
                  <div>
                    <div className="h-40 bg-stone-warm border border-border rounded-sm mb-4 overflow-hidden flex items-center justify-center">
                      {d.preview_url ? (
                        <img src={d.preview_url} alt={d.name} className="max-h-full object-contain" />
                      ) : (
                        <FolderOpen className="w-8 h-8 text-zinc-400" />
                      )}
                    </div>
                    <h3 className="font-display font-bold text-lg">{d.name}</h3>
                    <div className="font-mono text-xs text-zinc-500 mt-1">
                      {d.product?.name} • Version v{d.current_version}
                    </div>
                  </div>
                  <button
                    onClick={() => navigate(`/studio?designId=${d.id}&productId=${d.product_id}`)}
                    className="btn-primary w-full mt-4 text-xs"
                  >
                    Reopen in Studio
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* CSV VARIABLE-DATA PROCESSOR */}
          {tab === 'csv' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 card-industrial p-6 space-y-5">
                <h2 className="font-display font-bold text-xl">CSV Variable-Data Batch Generator</h2>
                <p className="text-sm text-zinc-600">
                  Upload a CSV for Race Bibs, MTB Boards, or Trophies. Map columns to template placeholders and generate one print-ready PDF per row.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="label-industrial">Target Product</label>
                    <select value={csvProductId} onChange={(e) => setCsvProductId(e.target.value)} className="input-industrial">
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label-industrial">Upload CSV File</label>
                    <input type="file" accept=".csv" onChange={handleCsvUpload} className="input-industrial text-xs" />
                  </div>
                </div>

                {uploadedCsv && (
                  <div className="p-4 bg-stone-warm border border-border rounded-sm space-y-4">
                    <div className="font-mono text-xs text-ink">
                      Detected {uploadedCsv.totalRows} rows • Headers: {uploadedCsv.headers.join(', ')}
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {['bib_number', 'athlete_name', 'category'].map((field) => (
                        <div key={field}>
                          <label className="label-industrial">{field}</label>
                          <select
                            value={csvMapping[field] || ''}
                            onChange={(e) => setCsvMapping((m) => ({ ...m, [field]: e.target.value }))}
                            className="input-industrial text-xs py-1.5"
                          >
                            <option value="">-- Ignore --</option>
                            {uploadedCsv.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-3">
                      <button onClick={handleValidateCsv} className="btn-secondary text-xs">Validate Rows</button>
                      {csvValidation && csvValidation.summary.validRows > 0 && (
                        <button onClick={handleProcessCsv} disabled={csvProcessing} className="btn-accent text-xs">
                          {csvProcessing ? 'Generating PDFs...' : `Generate ${csvValidation.summary.validRows} Print Files`}
                        </button>
                      )}
                    </div>
                    {csvValidation && (
                      <div className="text-xs font-mono">
                        Valid: {csvValidation.summary.validRows} | Invalid: {csvValidation.summary.invalidRows}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 card-industrial p-6">
                <h3 className="font-mono text-xs uppercase tracking-widest text-amber-600 mb-4">Your CSV Batch Jobs</h3>
                <div className="space-y-3">
                  {csvJobs.map((j) => (
                    <div key={j.id} className="p-3 bg-stone-warm border border-border rounded-sm flex items-center justify-between">
                      <div>
                        <div className="font-medium text-sm">{j.original_filename}</div>
                        <div className="font-mono text-xs text-zinc-500">
                          {j.valid_rows}/{j.total_rows} valid • {j.status}
                        </div>
                      </div>
                      {j.status === 'completed' && (
                        <button onClick={() => handleDownloadCsvZip(j.id)} className="btn-primary py-1.5 px-3 text-xs">
                          <Download className="w-3.5 h-3.5" /> ZIP
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* PROFILE */}
          {tab === 'profile' && (
            <form onSubmit={handleProfileSave} className="card-industrial p-6 max-w-lg space-y-4">
              <h2 className="font-display font-bold text-xl">Account Settings</h2>
              {profileMsg && <div className="p-2 bg-emerald-50 text-emerald-800 text-xs rounded-sm">{profileMsg}</div>}
              <div>
                <label className="label-industrial">Full Name</label>
                <input
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm((f) => ({ ...f, full_name: e.target.value }))}
                  className="input-industrial"
                />
              </div>
              <div>
                <label className="label-industrial">Phone</label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                  className="input-industrial"
                />
              </div>
              <div>
                <label className="label-industrial">Company</label>
                <input
                  value={profileForm.company}
                  onChange={(e) => setProfileForm((f) => ({ ...f, company: e.target.value }))}
                  className="input-industrial"
                />
              </div>
              <button type="submit" className="btn-primary text-xs">Save Profile</button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
