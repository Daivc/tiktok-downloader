import { useState, useMemo } from 'react';
import { api, fmtNum, fmtDate, makeFilename } from '../lib/api';
import { useChannelLoader } from '../hooks/useChannelLoader';

// ─── Filter logic ─────────────────────────────────────────────────────────────
function applyFilters(items, filters) {
  return items.filter(item => {
    const s = item.stats;
    if (filters.type !== 'all' && item.type !== filters.type) return false;
    if (filters.minPlays && s.plays < parseInt(filters.minPlays)) return false;
    if (filters.maxPlays && s.plays > parseInt(filters.maxPlays)) return false;
    if (filters.minLikes && s.likes < parseInt(filters.minLikes)) return false;
    if (filters.maxLikes && s.likes > parseInt(filters.maxLikes)) return false;
    if (filters.minComments && s.comments < parseInt(filters.minComments)) return false;
    if (filters.keyword && !item.desc.toLowerCase().includes(filters.keyword.toLowerCase())) return false;
    if (filters.dateFrom) {
      const from = new Date(filters.dateFrom).getTime() / 1000;
      if (item.createTime < from) return false;
    }
    if (filters.dateTo) {
      const to = new Date(filters.dateTo).getTime() / 1000 + 86400;
      if (item.createTime > to) return false;
    }
    return true;
  });
}

// ─── Sort ─────────────────────────────────────────────────────────────────────
function applySorting(items, sort) {
  const copy = [...items];
  const map = {
    newest: (a, b) => b.createTime - a.createTime,
    oldest: (a, b) => a.createTime - b.createTime,
    mostPlays: (a, b) => b.stats.plays - a.stats.plays,
    mostLikes: (a, b) => b.stats.likes - a.stats.likes,
    mostComments: (a, b) => b.stats.comments - a.stats.comments,
  };
  return copy.sort(map[sort] || map.newest);
}

const DEFAULT_FILTERS = {
  type: 'all', keyword: '', minPlays: '', maxPlays: '',
  minLikes: '', maxLikes: '', minComments: '', dateFrom: '', dateTo: '',
};

export function ChannelPage() {
  const [channelUrl, setChannelUrl] = useState('');
  const [channelInfo, setChannelInfo] = useState(null);
  const [infoError, setInfoError] = useState(null);
  const [infoLoading, setInfoLoading] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sort, setSort] = useState('newest');
  const [selected, setSelected] = useState(new Set());
  const [downloading, setDownloading] = useState(false);
  const [dlMsg, setDlMsg] = useState('');

  const { items, loading, progress, error, loadAll, cancel } = useChannelLoader();

  // Filtered + sorted
  const filtered = useMemo(() => applySorting(applyFilters(items, filters), sort), [items, filters, sort]);

  const handleLoadChannel = async (e) => {
    e.preventDefault();
    setInfoError(null);
    setChannelInfo(null);
    setInfoLoading(true);
    try {
      const { data } = await api.getChannelInfo(channelUrl.trim());
      setChannelInfo(data);
      // Bắt đầu load tất cả posts bằng username
      loadAll(data.user.uniqueId, 500);
    } catch (e) {
      setInfoError(e.message);
    } finally {
      setInfoLoading(false);
    }
  };

  const toggleSelect = (id) => {
    setSelected(s => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const selectAll = () => setSelected(new Set(filtered.map(i => i.id)));
  const selectNone = () => setSelected(new Set());

  const handleBatchDownload = async () => {
    const toDownload = filtered.filter(i => selected.has(i.id)).map(i => ({
      ...i,
      filename: makeFilename(i),
    }));
    if (!toDownload.length) return;

    setDownloading(true);
    setDlMsg(`Đang tải ${toDownload.length} items...`);
    try {
      const res = await api.batchDownload(toDownload, `@${channelInfo?.user?.uniqueId}_batch`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `@${channelInfo?.user?.uniqueId}_batch.zip`;
      a.click();
      URL.revokeObjectURL(url);
      setDlMsg(`✅ Đã tải ${toDownload.length} items`);
    } catch (e) {
      setDlMsg('❌ Lỗi: ' + e.message);
    } finally {
      setDownloading(false);
    }
  };

  const handleExportComments = async () => {
    const toExport = filtered.filter(i => selected.has(i.id));
    if (!toExport.length) return;
    setDownloading(true);
    setDlMsg(`Đang export comments cho ${toExport.length} posts (có thể mất vài phút)...`);
    try {
      const res = await api.batchComments(toExport, `comments_@${channelInfo?.user?.uniqueId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `comments_@${channelInfo?.user?.uniqueId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setDlMsg('✅ Đã export comments');
    } catch (e) {
      setDlMsg('❌ ' + e.message);
    } finally {
      setDownloading(false);
    }
  };

  const setFilter = (key, val) => setFilters(f => ({ ...f, [key]: val }));

  return (
    <div style={styles.page}>
      <h2 style={styles.title}>📊 Phân tích & tải kênh</h2>

      {/* URL input */}
      <form onSubmit={handleLoadChannel} style={styles.form}>
        <input
          style={styles.input}
          value={channelUrl}
          onChange={e => setChannelUrl(e.target.value)}
          placeholder="Link kênh TikTok, ví dụ: https://www.tiktok.com/@username"
        />
        <button style={styles.btn} type="submit" disabled={infoLoading || loading}>
          {infoLoading ? '⏳...' : '🔍 Load kênh'}
        </button>
      </form>

      {infoError && <div style={styles.error}>❌ {infoError}</div>}

      {/* Channel info */}
      {channelInfo && (
        <ChannelHeader info={channelInfo} />
      )}

      {/* Loading progress */}
      {loading && (
        <div style={styles.progressBar}>
          ⏳ Đang tải... {progress} posts
          <button style={styles.cancelBtn} onClick={cancel}>Dừng</button>
        </div>
      )}
      {error && <div style={styles.error}>❌ {error}</div>}

      {/* Filters (hiện sau khi có data) */}
      {items.length > 0 && (
        <>
          <FilterPanel filters={filters} setFilter={setFilter} sort={sort} setSort={setSort} />

          {/* Actions bar */}
          <div style={styles.actionBar}>
            <span style={styles.countText}>
              Hiển thị <b>{filtered.length}</b> / {items.length} posts
              {selected.size > 0 && ` — đã chọn ${selected.size}`}
            </span>
            <div style={styles.actionBtns}>
              <button style={styles.actionBtn} onClick={selectAll}>Chọn tất cả</button>
              <button style={styles.actionBtn} onClick={selectNone}>Bỏ chọn</button>
              <button
                style={{ ...styles.actionBtn, background: '#1677ff', color: '#fff' }}
                onClick={handleBatchDownload}
                disabled={!selected.size || downloading}
              >
                ⬇ Tải {selected.size} items
              </button>
              <button
                style={{ ...styles.actionBtn, background: '#fa8c16', color: '#fff' }}
                onClick={handleExportComments}
                disabled={!selected.size || downloading}
              >
                💬 Export comments
              </button>
            </div>
          </div>

          {dlMsg && (
            <div style={styles.dlMsg}>{dlMsg}</div>
          )}

          {/* Grid */}
          <div style={styles.grid}>
            {filtered.map(item => (
              <VideoCard
                key={item.id}
                item={item}
                selected={selected.has(item.id)}
                onToggle={() => toggleSelect(item.id)}
              />
            ))}
          </div>
          {filtered.length === 0 && (
            <div style={styles.empty}>Không có kết quả khớp với bộ lọc</div>
          )}
        </>
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ChannelHeader({ info }) {
  const u = info.user || {};
  const s = info.stats || {};
  return (
    <div style={styles.channelHeader}>
      <img src={u.avatarThumb} alt="" style={styles.channelAvatar} />
      <div>
        <div style={styles.channelName}>{u.nickname}</div>
        <div style={styles.channelId}>@{u.uniqueId}</div>
        <div style={styles.channelStats}>
          <span>👥 {fmtNum(s.followerCount)} followers</span>
          <span>❤️ {fmtNum(s.heartCount)}</span>
          <span>📹 {fmtNum(s.videoCount)} videos</span>
        </div>
      </div>
    </div>
  );
}

function FilterPanel({ filters, setFilter, sort, setSort }) {
  return (
    <div style={styles.filterPanel}>
      <div style={styles.filterRow}>
        <FilterSelect label="Loại" value={filters.type} onChange={v => setFilter('type', v)}>
          <option value="all">Tất cả</option>
          <option value="video">Video</option>
          <option value="photo">Ảnh</option>
        </FilterSelect>

        <FilterSelect label="Sắp xếp" value={sort} onChange={setSort}>
          <option value="newest">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
          <option value="mostPlays">Nhiều view nhất</option>
          <option value="mostLikes">Nhiều like nhất</option>
          <option value="mostComments">Nhiều comment nhất</option>
        </FilterSelect>

        <FilterInput label="Từ khóa" value={filters.keyword} onChange={v => setFilter('keyword', v)} placeholder="Tìm trong caption..." />
      </div>

      <div style={styles.filterRow}>
        <FilterInput label="Views tối thiểu" value={filters.minPlays} onChange={v => setFilter('minPlays', v)} placeholder="0" type="number" />
        <FilterInput label="Views tối đa" value={filters.maxPlays} onChange={v => setFilter('maxPlays', v)} placeholder="∞" type="number" />
        <FilterInput label="Likes tối thiểu" value={filters.minLikes} onChange={v => setFilter('minLikes', v)} placeholder="0" type="number" />
        <FilterInput label="Comment tối thiểu" value={filters.minComments} onChange={v => setFilter('minComments', v)} placeholder="0" type="number" />
      </div>

      <div style={styles.filterRow}>
        <FilterInput label="Từ ngày" value={filters.dateFrom} onChange={v => setFilter('dateFrom', v)} type="date" />
        <FilterInput label="Đến ngày" value={filters.dateTo} onChange={v => setFilter('dateTo', v)} type="date" />
      </div>
    </div>
  );
}

function FilterInput({ label, value, onChange, placeholder, type = 'text' }) {
  return (
    <label style={styles.filterLabel}>
      <span style={styles.filterLabelText}>{label}</span>
      <input
        type={type}
        style={styles.filterInput}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label style={styles.filterLabel}>
      <span style={styles.filterLabelText}>{label}</span>
      <select style={styles.filterInput} value={value} onChange={e => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

function VideoCard({ item, selected, onToggle }) {
  return (
    <div
      style={{ ...styles.videoCard, ...(selected ? styles.videoCardSelected : {}) }}
      onClick={onToggle}
    >
      <div style={styles.thumbBox}>
        <img src={item.coverUrl} alt="" style={styles.cardThumb} />
        <span style={styles.cardTypeBadge}>{item.type === 'photo' ? '🖼️' : '🎬'}</span>
        {selected && <div style={styles.selectedOverlay}>✓</div>}
      </div>
      <div style={styles.cardBody}>
        <p style={styles.cardDesc}>{item.desc || '—'}</p>
        <div style={styles.cardStats}>
          <span>▶ {fmtNum(item.stats.plays)}</span>
          <span>❤ {fmtNum(item.stats.likes)}</span>
          <span>💬 {fmtNum(item.stats.comments)}</span>
        </div>
        <div style={styles.cardDate}>{fmtDate(item.createTime)}</div>
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  page: { padding: '0 0 40px' },
  title: { fontSize: 20, fontWeight: 700, marginBottom: 16 },
  form: { display: 'flex', gap: 8, marginBottom: 16 },
  input: { flex: 1, padding: '10px 14px', borderRadius: 8, border: '1px solid #ddd', fontSize: 14 },
  btn: { padding: '10px 20px', background: '#ff4d4f', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' },
  error: { background: '#fff2f0', border: '1px solid #ffccc7', borderRadius: 8, padding: '10px 14px', color: '#cf1322', marginBottom: 16 },
  progressBar: { background: '#e6f7ff', border: '1px solid #91d5ff', borderRadius: 8, padding: '10px 14px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 },
  cancelBtn: { padding: '4px 12px', borderRadius: 6, border: '1px solid #999', background: '#fff', cursor: 'pointer', fontSize: 12 },
  channelHeader: { display: 'flex', gap: 16, alignItems: 'center', background: '#fff', borderRadius: 12, padding: 16, marginBottom: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
  channelAvatar: { width: 60, height: 60, borderRadius: '50%', objectFit: 'cover' },
  channelName: { fontWeight: 700, fontSize: 16 },
  channelId: { color: '#888', fontSize: 13 },
  channelStats: { display: 'flex', gap: 16, marginTop: 6, fontSize: 13, color: '#555' },
  filterPanel: { background: '#fff', borderRadius: 12, padding: '16px 20px', marginBottom: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
  filterRow: { display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 12 },
  filterLabel: { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 140, flex: '1 1 140px' },
  filterLabelText: { fontSize: 11, fontWeight: 600, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 },
  filterInput: { padding: '7px 10px', borderRadius: 6, border: '1px solid #ddd', fontSize: 13 },
  actionBar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  countText: { fontSize: 13, color: '#555' },
  actionBtns: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  actionBtn: { padding: '7px 14px', borderRadius: 8, border: '1px solid #ddd', background: '#fff', cursor: 'pointer', fontSize: 13 },
  dlMsg: { background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontSize: 13 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 },
  empty: { textAlign: 'center', color: '#aaa', padding: 40 },
  videoCard: { background: '#fff', borderRadius: 10, overflow: 'hidden', cursor: 'pointer', boxShadow: '0 1px 6px rgba(0,0,0,0.08)', border: '2px solid transparent', transition: 'border-color .15s' },
  videoCardSelected: { borderColor: '#1677ff' },
  thumbBox: { position: 'relative' },
  cardThumb: { width: '100%', aspectRatio: '9/16', objectFit: 'cover', display: 'block' },
  cardTypeBadge: { position: 'absolute', top: 6, left: 6, background: 'rgba(0,0,0,0.55)', color: '#fff', borderRadius: 5, padding: '1px 6px', fontSize: 11 },
  selectedOverlay: { position: 'absolute', inset: 0, background: 'rgba(22,119,255,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, color: '#fff', fontWeight: 700 },
  cardBody: { padding: '8px 10px 10px' },
  cardDesc: { fontSize: 12, color: '#333', margin: '0 0 6px', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  cardStats: { display: 'flex', gap: 8, fontSize: 11, color: '#888' },
  cardDate: { fontSize: 11, color: '#bbb', marginTop: 4 },
};
