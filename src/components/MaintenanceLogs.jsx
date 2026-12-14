import React, { useState, useEffect, useMemo } from "react";
import {
  Filter,
  Calendar,
  Wrench,
  CheckCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Database,
  ClipboardList,
} from "lucide-react";
import { API_BASE_URL } from "../config";

const PAGE_SIZE = 50;

// Ubah 1 baris maintenance/failure dari database jadi 1 entri log.
// Data asli (dataset Azure PdM) punya kolom:
//   component != 'no_maintenance' -> komponen diganti saat maintenance
//   failure   != 'none'           -> mesin mengalami kegagalan pada komponen tsb
const toHistoryLog = (row) => {
  const isFailure = row.failure && row.failure !== "none";
  const component =
    row.component && row.component !== "no_maintenance"
      ? row.component
      : isFailure
      ? row.failure
      : "-";
  const hasError = row.error_id && row.error_id !== "no_error";

  let description;
  if (isFailure) {
    description = `Kegagalan pada ${row.failure}${
      hasError ? ` (kode error ${row.error_id})` : ""
    }. Komponen ${component} diperbaiki/diganti setelah kegagalan.`;
  } else {
    description = `Penggantian terjadwal komponen ${component}${
      hasError ? ` (tercatat kode error ${row.error_id})` : ""
    }.`;
  }

  return {
    id: `LOG-${String(row.id).padStart(6, "0")}`,
    machineId: String(row.machine_id),
    machineName: `${row.model} #${row.machine_id}`,
    model: row.model,
    age: row.age,
    type: isFailure ? "Corrective" : "Preventive",
    status: "Completed",
    priority: isFailure ? "High" : "Low",
    component,
    failure: row.failure,
    errorId: row.error_id,
    date: new Date(row.datetime),
    description,
  };
};

// Tugas predictive yang masih terbuka, dibuat dari hasil prediksi LSTM.
const toPredictiveTask = (machine) => ({
  id: `TASK-${String(machine.uid).padStart(3, "0")}`,
  machineId: String(machine.uid),
  machineName: `${machine.type} #${machine.uid}`,
  model: machine.type,
  age: machine.age,
  type: "Predictive",
  status: "Open",
  priority: machine.status === "Critical" ? "High" : "Medium",
  component: "-",
  failure: "none",
  errorId: "no_error",
  date: machine.lastReading ? new Date(machine.lastReading) : new Date(),
  description: `Model LSTM memprediksi risiko kegagalan ${machine.risk}% (status ${machine.status}). Jadwalkan inspeksi sebelum terjadi kegagalan.`,
});

const PRIORITY_ORDER = { High: 3, Medium: 2, Low: 1 };

const MaintenanceLogs = ({ machines, searchQuery }) => {
  const [historyRows, setHistoryRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [sortConfig, setSortConfig] = useState({ key: "date", direction: "desc" });
  const [expandedLog, setExpandedLog] = useState(null);

  // Ambil riwayat maintenance asli dari backend (sekali saat halaman dibuka)
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/maintenance-logs`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((rows) => {
        if (!cancelled) setHistoryRows(rows);
      })
      .catch((err) => {
        console.error("Error loading maintenance logs:", err);
        if (!cancelled) setError("Gagal memuat maintenance logs dari server.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const logs = useMemo(() => {
    const history = historyRows.map(toHistoryLog);
    const tasks = machines
      .filter((m) => m.status === "Critical" || m.status === "Warning")
      .map(toPredictiveTask);
    return [...tasks, ...history];
  }, [historyRows, machines]);

  const filteredLogs = useMemo(() => {
    let result = logs;
    if (statusFilter !== "All") result = result.filter((l) => l.status === statusFilter);
    if (typeFilter !== "All") result = result.filter((l) => l.type === typeFilter);
    if (priorityFilter !== "All") result = result.filter((l) => l.priority === priorityFilter);

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (l) =>
          l.id.toLowerCase().includes(q) ||
          l.machineId.toLowerCase() === q.replace("#", "") ||
          l.machineName.toLowerCase().includes(q) ||
          l.component.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q)
      );
    }

    const { key, direction } = sortConfig;
    const value = (l) => (key === "priority" ? PRIORITY_ORDER[l.priority] || 0 : l[key]);
    return [...result].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      if (va < vb) return direction === "asc" ? -1 : 1;
      if (va > vb) return direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [logs, statusFilter, typeFilter, priorityFilter, searchQuery, sortConfig]);

  // Paging: kembali ke halaman pertama kalau filter/sort berubah
  const filterKey = [statusFilter, typeFilter, priorityFilter, searchQuery, sortConfig.key, sortConfig.direction].join("|");
  const [paging, setPaging] = useState({ key: filterKey, count: PAGE_SIZE });
  const visibleCount = paging.key === filterKey ? paging.count : PAGE_SIZE;

  const requestSort = (key) => {
    let direction = "desc";
    if (sortConfig.key === key && sortConfig.direction === "desc") direction = "asc";
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key) => {
    if (sortConfig.key !== key) return null;
    return sortConfig.direction === "asc" ? (
      <ChevronUp className="w-4 h-4" />
    ) : (
      <ChevronDown className="w-4 h-4" />
    );
  };

  const getStatusColor = (status) =>
    status === "Completed" ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700";

  const getPriorityColor = (priority) => {
    switch (priority) {
      case "High":
        return "bg-rose-100 text-rose-700";
      case "Medium":
        return "bg-amber-100 text-amber-700";
      default:
        return "bg-slate-100 text-slate-700";
    }
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case "Preventive":
        return <CheckCircle className="w-4 h-4 text-emerald-500" />;
      case "Corrective":
        return <Wrench className="w-4 h-4 text-amber-500" />;
      case "Predictive":
        return <AlertTriangle className="w-4 h-4 text-blue-500" />;
      default:
        return <Calendar className="w-4 h-4 text-slate-500" />;
    }
  };

  const formatDate = (d, long = false) =>
    d.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: long ? "long" : "short",
      year: "numeric",
      ...(long ? { hour: "2-digit", minute: "2-digit" } : {}),
    });

  // Statistik dari data yang sedang ditampilkan (setelah filter)
  const totalLogs = filteredLogs.length;
  const failureCount = filteredLogs.filter((l) => l.type === "Corrective").length;
  const preventiveCount = filteredLogs.filter((l) => l.type === "Preventive").length;
  const openTasks = filteredLogs.filter((l) => l.status === "Open").length;

  const statCards = [
    { title: "Total Logs", value: totalLogs, note: "Riwayat + tugas terbuka", icon: Calendar, color: "bg-blue-500", noteColor: "text-slate-500" },
    { title: "Failures Repaired", value: failureCount, note: "Corrective maintenance", icon: Wrench, color: "bg-amber-500", noteColor: "text-amber-600" },
    { title: "Preventive Replacements", value: preventiveCount, note: "Penggantian terjadwal", icon: CheckCircle, color: "bg-emerald-500", noteColor: "text-emerald-600" },
    { title: "Open Predictive Tasks", value: openTasks, note: openTasks ? "Dari prediksi LSTM" : "Tidak ada", icon: ClipboardList, color: "bg-rose-500", noteColor: openTasks ? "text-rose-600" : "text-emerald-600" },
  ];

  const selectClass =
    "appearance-none pl-3 pr-8 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="space-y-6">
      {/* Header with Stats */}
      <div className="grid grid-cols-1 @md:grid-cols-2 @5xl:grid-cols-4 gap-6">
        {statCards.map((c) => (
          <div key={c.title} className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm">
            <div className="flex justify-between items-start gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-500 mb-1">{c.title}</p>
                <h3 className="text-2xl font-bold text-slate-800">{loading ? "…" : c.value}</h3>
              </div>
              <div className={`p-2 rounded-lg shrink-0 ${c.color}`}>
                <c.icon className="w-5 h-5 text-white" />
              </div>
            </div>
            <p className={`mt-4 text-xs font-medium ${c.noteColor}`}>{c.note}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm">
        <div className="flex flex-wrap gap-4 items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">Maintenance Logs</h2>
          <div className="flex flex-wrap gap-3">
            <div className="relative">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selectClass}>
                <option value="All">All Status</option>
                <option value="Open">Open</option>
                <option value="Completed">Completed</option>
              </select>
              <Filter className="w-4 h-4 absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
            <div className="relative">
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={selectClass}>
                <option value="All">All Types</option>
                <option value="Predictive">Predictive</option>
                <option value="Corrective">Corrective</option>
                <option value="Preventive">Preventive</option>
              </select>
              <Filter className="w-4 h-4 absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
            <div className="relative">
              <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className={selectClass}>
                <option value="All">All Priorities</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <Filter className="w-4 h-4 absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="hidden @5xl:table-cell px-4 py-3 font-semibold whitespace-nowrap">Log ID</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Machine</th>
                <th className="px-4 py-3 font-semibold">
                  <button onClick={() => requestSort("type")} className="flex items-center gap-1">
                    Type {getSortIndicator("type")}
                  </button>
                </th>
                <th className="hidden @5xl:table-cell px-4 py-3 font-semibold">Component</th>
                <th className="px-4 py-3 font-semibold">
                  <button onClick={() => requestSort("status")} className="flex items-center gap-1">
                    Status {getSortIndicator("status")}
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold">
                  <button onClick={() => requestSort("priority")} className="flex items-center gap-1">
                    Priority {getSortIndicator("priority")}
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold">
                  <button onClick={() => requestSort("date")} className="flex items-center gap-1">
                    Date {getSortIndicator("date")}
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold"></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-8 text-slate-500">
                    Memuat maintenance logs...
                  </td>
                </tr>
              ) : filteredLogs.length > 0 ? (
                filteredLogs.slice(0, visibleCount).map((log) => (
                  <React.Fragment key={log.id}>
                    <tr
                      onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
                      className="hover:bg-slate-50 cursor-pointer border-b border-slate-100 transition-colors"
                    >
                      <td className="hidden @5xl:table-cell px-4 py-4 font-medium text-slate-700 whitespace-nowrap">{log.id}</td>
                      <td className="px-4 py-4 text-slate-600 whitespace-nowrap">{log.machineName}</td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          {getTypeIcon(log.type)}
                          <span className="text-slate-600">{log.type}</span>
                        </div>
                      </td>
                      <td className="hidden @5xl:table-cell px-4 py-4 text-slate-600">{log.component}</td>
                      <td className="px-4 py-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${getStatusColor(log.status)}`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${getPriorityColor(log.priority)}`}>
                          {log.priority}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-slate-600 whitespace-nowrap">{formatDate(log.date)}</td>
                      <td className="px-4 py-4 text-right text-slate-400">
                        {expandedLog === log.id ? <ChevronUp className="w-5 h-5 inline" /> : <ChevronDown className="w-5 h-5 inline" />}
                      </td>
                    </tr>

                    {expandedLog === log.id && (
                      <tr className="border-b border-slate-100">
                        <td colSpan="8" className="p-6 bg-slate-50">
                          <h4 className="font-semibold text-slate-800 mb-2">Description</h4>
                          <p className="text-sm text-slate-600 leading-relaxed">{log.description}</p>
                          <div className="mt-4 grid grid-cols-2 @3xl:grid-cols-4 gap-4 text-sm">
                            <div>
                              <p className="text-slate-500">Log ID</p>
                              <p className="font-medium text-slate-700">{log.id}</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Component</p>
                              <p className="font-medium text-slate-700">{log.component}</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Machine ID</p>
                              <p className="font-medium text-slate-700">{log.machineId}</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Model / Age</p>
                              <p className="font-medium text-slate-700">
                                {log.model}
                                {log.age != null ? ` / ${log.age} th` : ""}
                              </p>
                            </div>
                            <div>
                              <p className="text-slate-500">Failure</p>
                              <p className="font-medium text-slate-700">{log.failure}</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Error Code</p>
                              <p className="font-medium text-slate-700">{log.errorId}</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Date</p>
                              <p className="font-medium text-slate-700">{formatDate(log.date, true)}</p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="text-center py-8">
                    <div className="flex flex-col items-center justify-center gap-4">
                      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center">
                        <Database className="w-8 h-8 text-slate-400" />
                      </div>
                      <p className="text-slate-500">
                        {error || "No maintenance logs found matching your criteria."}
                      </p>
                      {!error && <p className="text-sm text-slate-400">Try adjusting your filters or search terms.</p>}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && filteredLogs.length > visibleCount && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-sm">
            <span className="text-slate-500">
              Menampilkan {visibleCount} dari {filteredLogs.length} log
            </span>
            <button
              onClick={() => setPaging({ key: filterKey, count: visibleCount + PAGE_SIZE })}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              Tampilkan lebih banyak
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MaintenanceLogs;
