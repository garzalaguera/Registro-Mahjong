import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus, Trash2, Pencil, ChevronLeft, ChevronRight, Trophy,
  History as HistoryIcon, BarChart2, Swords, Check, X, Dices
} from 'lucide-react';
import { db } from './firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';

const playersDocRef = doc(db, 'mahjong', 'players');
const gamesDocRef = doc(db, 'mahjong', 'games');

// ---------- helpers ----------

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayStr() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 10);
}

function formatDateShort(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
}

function startOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - day);
  return d;
}

function formatMonthLabel(d) {
  const s = d.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatWeekLabel(start, end) {
  const sameMonth = start.getMonth() === end.getMonth();
  if (sameMonth) {
    const month = start.toLocaleDateString('es-MX', { month: 'long' });
    return `${start.getDate()}\u2013${end.getDate()} de ${month} ${end.getFullYear()}`;
  }
  const sm = start.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '');
  const em = end.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '');
  return `${start.getDate()} ${sm} \u2013 ${end.getDate()} ${em} ${end.getFullYear()}`;
}

function getPeriodRange(mode, offset) {
  const now = new Date();
  if (mode === 'semana') {
    const start = startOfWeek(now);
    start.setDate(start.getDate() + offset * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end, label: formatWeekLabel(start, end) };
  }
  if (mode === 'mes') {
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0, 23, 59, 59, 999);
    return { start, end, label: formatMonthLabel(start) };
  }
  if (mode === 'anio') {
    const year = now.getFullYear() + offset;
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);
    return { start, end, label: String(year) };
  }
  return null;
}

function filterGamesByPeriod(games, mode, offset) {
  if (mode === 'todos') return games;
  const range = getPeriodRange(mode, offset);
  return games.filter((g) => {
    const gd = new Date(g.date + 'T12:00:00');
    return gd >= range.start && gd <= range.end;
  });
}

// ---------- small UI pieces ----------

function TypeFilter({ value, onChange }) {
  const opts = [
    { v: 'todos', l: 'Todos' },
    { v: 3, l: '3 jugadores' },
    { v: 4, l: '4 jugadores' },
  ];
  return (
    <div className="segmented">
      {opts.map((o) => (
        <button
          key={o.v}
          className={value === o.v ? 'active' : ''}
          onClick={() => onChange(o.v)}
          type="button"
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

function PeriodFilter({ mode, setMode, offset, setOffset }) {
  const opts = [
    { v: 'todos', l: 'Todo' },
    { v: 'semana', l: 'Semana' },
    { v: 'mes', l: 'Mes' },
    { v: 'anio', l: 'A\u00f1o' },
  ];
  function changeMode(v) {
    setMode(v);
    setOffset(0);
  }
  const range = mode !== 'todos' ? getPeriodRange(mode, offset) : null;
  return (
    <div className="filter-bar">
      <div className="segmented">
        {opts.map((o) => (
          <button
            key={o.v}
            className={mode === o.v ? 'active' : ''}
            onClick={() => changeMode(o.v)}
            type="button"
          >
            {o.l}
          </button>
        ))}
      </div>
      {range && (
        <div className="period-nav">
          <button type="button" onClick={() => setOffset(offset - 1)} aria-label="Periodo anterior">
            <ChevronLeft size={16} />
          </button>
          <span>{range.label}</span>
          <button
            type="button"
            onClick={() => setOffset(Math.min(0, offset + 1))}
            disabled={offset >= 0}
            aria-label="Periodo siguiente"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- game form (crear / editar) ----------

function GameForm({ players, initial, onSubmit, onCancel, onAddPlayer, submitLabel }) {
  const [type, setType] = useState(initial ? initial.playerIds.length : 3);
  const [selected, setSelected] = useState(initial ? initial.playerIds : []);
  const [winnerId, setWinnerId] = useState(initial ? initial.winnerId : '');
  const [date, setDate] = useState(initial ? initial.date : todayStr());
  const [newName, setNewName] = useState('');

  function handleTypeChange(t) {
    setType(t);
    setSelected((prev) => {
      const next = prev.slice(0, t);
      if (winnerId && !next.includes(winnerId)) setWinnerId('');
      return next;
    });
  }

  function toggleSelect(id) {
    setSelected((prev) => {
      if (prev.includes(id)) {
        if (winnerId === id) setWinnerId('');
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= type) return prev;
      return [...prev, id];
    });
  }

  async function handleAdd() {
    const name = newName.trim();
    if (!name) return;
    const created = await onAddPlayer(name);
    setNewName('');
    if (created) {
      setSelected((prev) => (prev.length < type && !prev.includes(created.id) ? [...prev, created.id] : prev));
    }
  }

  const canSubmit = selected.length === type && winnerId && date;
  const notEnoughPlayers = players.length < type;

  function playerName(id) {
    const p = players.find((x) => x.id === id);
    return p ? p.name : '\u2014';
  }

  return (
    <div className="game-form">
      <div className="field">
        <span className="field-label">Tipo de partida</span>
        <TypeFilter value={type} onChange={handleTypeChange} />
      </div>

      <div className="field">
        <span className="field-label">Fecha</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} max={todayStr()} />
      </div>

      <div className="field">
        <span className="field-label">
          Jugadores ({selected.length}/{type})
        </span>
        {notEnoughPlayers && (
          <p className="hint">Agrega al menos {type} jugadores al cat\u00e1logo para poder registrar esta partida.</p>
        )}
        <div className="chip-grid">
          {players.map((p) => {
            const isSel = selected.includes(p.id);
            const disabled = !isSel && selected.length >= type;
            return (
              <button
                type="button"
                key={p.id}
                className={`chip ${isSel ? 'selected' : ''} ${disabled ? 'disabled' : ''}`}
                onClick={() => !disabled && toggleSelect(p.id)}
              >
                {p.name}
              </button>
            );
          })}
        </div>
        <div className="add-player-row">
          <input
            type="text"
            placeholder="Agregar nueva persona a la familia"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
          />
          <button type="button" className="btn btn-ghost" onClick={handleAdd}>
            <Plus size={16} /> Agregar
          </button>
        </div>
      </div>

      {selected.length === type && (
        <div className="field">
          <span className="field-label">\u00bfQui\u00e9n gan\u00f3?</span>
          <div className="chip-grid">
            {selected.map((id) => (
              <button
                type="button"
                key={id}
                className={`chip winner-chip ${winnerId === id ? 'selected' : ''}`}
                onClick={() => setWinnerId(id)}
              >
                <Trophy size={14} /> {playerName(id)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            <X size={16} /> Cancelar
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canSubmit}
          onClick={() => onSubmit({ date, playerIds: selected, winnerId })}
        >
          <Check size={16} /> {submitLabel}
        </button>
      </div>
    </div>
  );
}

// ---------- main app ----------

export default function App() {
  const [players, setPlayers] = useState([]);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState('registrar');

  useEffect(() => {
    let gotPlayers = false;
    let gotGames = false;
    const checkLoaded = () => {
      if (gotPlayers && gotGames) setLoading(false);
    };
    const unsubP = onSnapshot(
      playersDocRef,
      (snap) => {
        setPlayers(snap.exists() ? snap.data().list || [] : []);
        gotPlayers = true;
        checkLoaded();
      },
      (err) => {
        console.error('Error leyendo jugadores', err);
        setLoadError(true);
        gotPlayers = true;
        checkLoaded();
      }
    );
    const unsubG = onSnapshot(
      gamesDocRef,
      (snap) => {
        setGames(snap.exists() ? snap.data().list || [] : []);
        gotGames = true;
        checkLoaded();
      },
      (err) => {
        console.error('Error leyendo partidas', err);
        setLoadError(true);
        gotGames = true;
        checkLoaded();
      }
    );
    return () => {
      unsubP();
      unsubG();
    };
  }, []);

  const addPlayer = useCallback(
    async (name) => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const existing = players.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
      if (existing) return existing;
      const newPlayer = { id: uid(), name: trimmed, createdAt: Date.now() };
      const next = [...players, newPlayer].sort((a, b) => a.name.localeCompare(b.name, 'es'));
      try {
        await setDoc(playersDocRef, { list: next });
      } catch (e) {
        console.error('No se pudo guardar el jugador', e);
      }
      return newPlayer;
    },
    [players]
  );

  const addGame = useCallback(
    async ({ date, playerIds, winnerId }) => {
      const newGame = { id: uid(), date, playerIds, winnerId, type: playerIds.length, createdAt: Date.now() };
      const next = [...games, newGame];
      try {
        await setDoc(gamesDocRef, { list: next });
      } catch (e) {
        console.error('No se pudo guardar la partida', e);
      }
    },
    [games]
  );

  const updateGame = useCallback(
    async (id, updates) => {
      const next = games.map((g) => (g.id === id ? { ...g, ...updates, type: updates.playerIds.length } : g));
      try {
        await setDoc(gamesDocRef, { list: next });
      } catch (e) {
        console.error('No se pudo actualizar la partida', e);
      }
    },
    [games]
  );

  const deleteGame = useCallback(
    async (id) => {
      const next = games.filter((g) => g.id !== id);
      try {
        await setDoc(gamesDocRef, { list: next });
      } catch (e) {
        console.error('No se pudo eliminar la partida', e);
      }
    },
    [games]
  );

  const playerName = useCallback((id) => players.find((p) => p.id === id)?.name || 'Desconocido', [players]);

  if (loading) {
    return (
      <div className="mayon-app">
        <Styles />
        <div className="loading">Cargando registro\u2026</div>
      </div>
    );
  }

  return (
    <div className="mayon-app">
      <Styles />
      <header className="header">
        <div className="header-inner">
          <div className="brand">
            <Dices size={22} />
            <h1>Registro de May\u00f3n</h1>
          </div>
          <p className="subtitle">El historial de partidas de la familia, en un solo lugar</p>
        </div>
        <nav className="tabs">
          <button className={tab === 'registrar' ? 'active' : ''} onClick={() => setTab('registrar')}>
            <Plus size={16} /> Registrar
          </button>
          <button className={tab === 'historial' ? 'active' : ''} onClick={() => setTab('historial')}>
            <HistoryIcon size={16} /> Historial
          </button>
          <button className={tab === 'estadisticas' ? 'active' : ''} onClick={() => setTab('estadisticas')}>
            <BarChart2 size={16} /> Estad\u00edsticas
          </button>
        </nav>
      </header>

      <main className="content">
        {loadError && (
          <p className="error-banner">
            No se pudo conectar con la base de datos. Revisa la configuraci\u00f3n en src/firebase.js y las reglas de
            Firestore (ver README.md).
          </p>
        )}
        {tab === 'registrar' && <RegistrarTab players={players} onAddPlayer={addPlayer} onAddGame={addGame} />}
        {tab === 'historial' && (
          <HistorialTab
            players={players}
            games={games}
            playerName={playerName}
            onAddPlayer={addPlayer}
            onUpdateGame={updateGame}
            onDeleteGame={deleteGame}
          />
        )}
        {tab === 'estadisticas' && <EstadisticasTab players={players} games={games} playerName={playerName} />}
      </main>

      <footer className="footer">Los datos se guardan en la nube y los ve toda la familia.</footer>
    </div>
  );
}

// ---------- tabs ----------

function RegistrarTab({ players, onAddPlayer, onAddGame }) {
  const [savedFlash, setSavedFlash] = useState(false);
  const [formKey, setFormKey] = useState(0);

  async function handleSubmit(data) {
    await onAddGame(data);
    setSavedFlash(true);
    setFormKey((k) => k + 1);
    setTimeout(() => setSavedFlash(false), 2200);
  }

  return (
    <section className="card">
      <h2 className="section-title">Nueva partida</h2>
      {savedFlash && <div className="flash">\u00a1Partida guardada!</div>}
      <GameForm
        key={formKey}
        players={players}
        initial={null}
        onAddPlayer={onAddPlayer}
        onSubmit={handleSubmit}
        submitLabel="Guardar partida"
      />
    </section>
  );
}

function HistorialTab({ players, games, playerName, onAddPlayer, onUpdateGame, onDeleteGame }) {
  const [filterPlayer, setFilterPlayer] = useState('todos');
  const [filterType, setFilterType] = useState('todos');
  const [periodMode, setPeriodMode] = useState('todos');
  const [periodOffset, setPeriodOffset] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const filtered = useMemo(() => {
    let g = games;
    if (filterType !== 'todos') g = g.filter((x) => x.type === filterType);
    if (filterPlayer !== 'todos') g = g.filter((x) => x.playerIds.includes(filterPlayer));
    g = filterGamesByPeriod(g, periodMode, periodOffset);
    return [...g].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
  }, [games, filterType, filterPlayer, periodMode, periodOffset]);

  return (
    <section className="card">
      <h2 className="section-title">Historial de partidas</h2>

      <div className="filters">
        <select value={filterPlayer} onChange={(e) => setFilterPlayer(e.target.value)}>
          <option value="todos">Todos los jugadores</option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <TypeFilter value={filterType} onChange={setFilterType} />
      </div>
      <PeriodFilter mode={periodMode} setMode={setPeriodMode} offset={periodOffset} setOffset={setPeriodOffset} />

      {filtered.length === 0 && (
        <p className="empty-state">No hay partidas registradas con estos filtros todav\u00eda.</p>
      )}

      <ul className="game-list">
        {filtered.map((g) => {
          if (editingId === g.id) {
            return (
              <li key={g.id} className="game-row editing">
                <GameForm
                  players={players}
                  initial={g}
                  onAddPlayer={onAddPlayer}
                  submitLabel="Guardar cambios"
                  onCancel={() => setEditingId(null)}
                  onSubmit={async (data) => {
                    await onUpdateGame(g.id, data);
                    setEditingId(null);
                  }}
                />
              </li>
            );
          }
          return (
            <li key={g.id} className="game-row">
              <div className="game-row-main">
                <div className="game-date">
                  <span className="date-day">{formatDateShort(g.date)}</span>
                  <span className="type-badge">{g.type} jugadores</span>
                </div>
                <div className="game-players">
                  {g.playerIds.map((pid) => (
                    <span key={pid} className={`player-pill ${pid === g.winnerId ? 'winner' : ''}`}>
                      {pid === g.winnerId && <Trophy size={12} />}
                      {playerName(pid)}
                    </span>
                  ))}
                </div>
              </div>
              {confirmDeleteId === g.id ? (
                <div className="confirm-row">
                  <span>\u00bfEliminar esta partida?</span>
                  <button className="btn btn-danger" onClick={() => { onDeleteGame(g.id); setConfirmDeleteId(null); }}>
                    S\u00ed, eliminar
                  </button>
                  <button className="btn btn-ghost" onClick={() => setConfirmDeleteId(null)}>
                    Cancelar
                  </button>
                </div>
              ) : (
                <div className="row-actions">
                  <button aria-label="Editar" onClick={() => setEditingId(g.id)}>
                    <Pencil size={15} />
                  </button>
                  <button aria-label="Eliminar" onClick={() => setConfirmDeleteId(g.id)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function EstadisticasTab({ players, games, playerName }) {
  const [view, setView] = useState('ranking');
  const [statsType, setStatsType] = useState('todos');
  const [periodMode, setPeriodMode] = useState('todos');
  const [periodOffset, setPeriodOffset] = useState(0);
  const [h2hPlayer, setH2hPlayer] = useState('');

  const periodGames = useMemo(
    () => filterGamesByPeriod(games, periodMode, periodOffset),
    [games, periodMode, periodOffset]
  );

  const filteredGames = useMemo(() => {
    if (statsType === 'todos') return periodGames;
    return periodGames.filter((x) => x.type === statsType);
  }, [periodGames, statsType]);

  const ranking = useMemo(() => {
    const map = {};
    filteredGames.forEach((g) => {
      g.playerIds.forEach((pid) => {
        if (!map[pid]) map[pid] = { played: 0, wins: 0 };
        map[pid].played += 1;
      });
      if (map[g.winnerId]) map[g.winnerId].wins += 1;
    });
    return Object.entries(map)
      .map(([pid, v]) => ({
        id: pid,
        name: playerName(pid),
        played: v.played,
        wins: v.wins,
        pct: v.played ? Math.round((v.wins / v.played) * 100) : 0,
      }))
      .sort((a, b) => b.wins - a.wins || b.pct - a.pct || a.name.localeCompare(b.name, 'es'));
  }, [filteredGames, playerName]);

  const maxWins = Math.max(1, ...ranking.map((r) => r.wins));

  // Desglose por tipo de partida (3 vs 4), independiente del filtro de tipo:
  // siempre compara ambos, respetando solo el filtro de periodo.
  const breakdown = useMemo(() => {
    const map = {};
    periodGames.forEach((g) => {
      g.playerIds.forEach((pid) => {
        if (!map[pid]) map[pid] = { 3: { played: 0, wins: 0 }, 4: { played: 0, wins: 0 } };
        map[pid][g.type].played += 1;
      });
      if (map[g.winnerId]) map[g.winnerId][g.type].wins += 1;
    });
    const withPct = (o) => ({ ...o, pct: o.played ? Math.round((o.wins / o.played) * 100) : 0 });
    return Object.entries(map)
      .map(([pid, v]) => ({
        id: pid,
        name: playerName(pid),
        p3: withPct(v[3]),
        p4: withPct(v[4]),
      }))
      .filter((r) => r.p3.played > 0 || r.p4.played > 0)
      .sort((a, b) => b.p3.wins + b.p4.wins - (a.p3.wins + a.p4.wins) || a.name.localeCompare(b.name, 'es'));
  }, [periodGames, playerName]);

  const h2h = useMemo(() => {
    if (!h2hPlayer) return [];
    const map = {};
    filteredGames.forEach((g) => {
      if (!g.playerIds.includes(h2hPlayer)) return;
      g.playerIds.forEach((pid) => {
        if (pid === h2hPlayer) return;
        if (!map[pid]) map[pid] = { together: 0, mainWins: 0, oppWins: 0, otherWins: 0 };
        map[pid].together += 1;
        if (g.winnerId === h2hPlayer) map[pid].mainWins += 1;
        else if (g.winnerId === pid) map[pid].oppWins += 1;
        else map[pid].otherWins += 1;
      });
    });
    return Object.entries(map)
      .map(([pid, v]) => ({ id: pid, name: playerName(pid), ...v }))
      .sort((a, b) => b.together - a.together);
  }, [filteredGames, h2hPlayer, playerName]);

  return (
    <section className="card">
      <h2 className="section-title">Estad\u00edsticas</h2>

      <div className="segmented view-switch">
        <button className={view === 'ranking' ? 'active' : ''} onClick={() => setView('ranking')} type="button">
          <Trophy size={15} /> Ranking
        </button>
        <button className={view === 'h2h' ? 'active' : ''} onClick={() => setView('h2h')} type="button">
          <Swords size={15} /> Enfrentamientos
        </button>
      </div>

      <div className="filters">
        <TypeFilter value={statsType} onChange={setStatsType} />
      </div>
      <PeriodFilter mode={periodMode} setMode={setPeriodMode} offset={periodOffset} setOffset={setPeriodOffset} />

      {view === 'ranking' && (
        <>
          {ranking.length === 0 && <p className="empty-state">No hay partidas con estos filtros todav\u00eda.</p>}
          <ol className="rank-list">
            {ranking.map((r, i) => (
              <li key={r.id} className="rank-row">
                <span className="rank-num">{i + 1}</span>
                <div className="rank-info">
                  <div className="rank-name-line">
                    <span className="rank-name">{r.name}</span>
                    <span className="rank-detail">
                      {r.wins} victorias \u00b7 {r.played} jugadas \u00b7 {r.pct}%
                    </span>
                  </div>
                  <div className="rank-bar-track">
                    <div className="rank-bar-fill" style={{ width: `${(r.wins / maxWins) * 100}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ol>

          {breakdown.length > 0 && (
            <div className="breakdown-block">
              <h3 className="subsection-title">Desglose por tipo de partida</h3>
              <p className="hint-muted">
                Ganados de jugados y porcentaje, por separado en partidas de 3 y de 4 jugadores (no aplica el filtro
                de tipo de arriba, ya que compara ambos).
              </p>
              <div className="breakdown-table">
                <div className="breakdown-header">
                  <span>Jugador</span>
                  <span>3 jugadores</span>
                  <span>4 jugadores</span>
                </div>
                {breakdown.map((r) => (
                  <div className="breakdown-row" key={r.id}>
                    <span className="breakdown-name">{r.name}</span>
                    <span className="breakdown-cell">
                      {r.p3.played > 0 ? `${r.p3.wins}/${r.p3.played} \u00b7 ${r.p3.pct}%` : '\u2014'}
                    </span>
                    <span className="breakdown-cell">
                      {r.p4.played > 0 ? `${r.p4.wins}/${r.p4.played} \u00b7 ${r.p4.pct}%` : '\u2014'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {view === 'h2h' && (
        <>
          <div className="field">
            <span className="field-label">Jugador</span>
            <select value={h2hPlayer} onChange={(e) => setH2hPlayer(e.target.value)}>
              <option value="">Selecciona una persona</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {h2hPlayer && h2h.length === 0 && (
            <p className="empty-state">A\u00fan no hay partidas de {playerName(h2hPlayer)} con estos filtros.</p>
          )}

          {h2hPlayer && h2h.length > 0 && (
            <div className="h2h-table">
              <div className="h2h-header">
                <span>Contra</span>
                <span>Juntos</span>
                <span>Gan\u00f3 {playerName(h2hPlayer)}</span>
                <span>Gan\u00f3 el otro</span>
                <span>Gan\u00f3 alguien m\u00e1s</span>
              </div>
              {h2h.map((row) => (
                <div className="h2h-row" key={row.id}>
                  <span className="h2h-name">{row.name}</span>
                  <span>{row.together}</span>
                  <span>{row.mainWins}</span>
                  <span>{row.oppWins}</span>
                  <span>{row.otherWins}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ---------- styles ----------

function Styles() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap');

      html, body, #root { height: 100%; }
      body { margin: 0; background: #F6F1E4; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }

      .mayon-app {
        --felt: #1F3B2E;
        --felt-dark: #14261C;
        --gold: #C9962C;
        --gold-light: #E3B75A;
        --cream: #F6F1E4;
        --paper: #FFFDF8;
        --ink: #241C12;
        --ink-soft: #6B5F4D;
        --line: #E4DAC4;
        --danger: #A6402F;
        --danger-dark: #7C2E20;
        color: var(--ink);
        background: var(--cream);
        min-height: 100vh;
        max-width: 640px;
        margin: 0 auto;
        line-height: 1.45;
      }
      .mayon-app *, .mayon-app *::before, .mayon-app *::after { box-sizing: border-box; }
      .mayon-app button { font-family: inherit; cursor: pointer; }
      .mayon-app button:focus-visible,
      .mayon-app input:focus-visible,
      .mayon-app select:focus-visible {
        outline: 2px solid var(--gold);
        outline-offset: 2px;
      }

      .loading { padding: 48px 20px; text-align: center; color: var(--ink-soft); }
      .error-banner {
        background: #FBEAE6; border: 1px solid #E7B7AB; color: var(--danger-dark);
        padding: 10px 12px; border-radius: 7px; font-size: 13px; margin-bottom: 14px;
      }

      .header { background: var(--felt); color: var(--cream); }
      .header-inner { padding: 22px 20px 16px; }
      .brand { display: flex; align-items: center; gap: 9px; color: var(--gold-light); }
      .brand h1 {
        font-family: 'Fraunces', serif;
        font-weight: 600;
        font-size: 25px;
        margin: 0;
        letter-spacing: 0.2px;
        color: var(--cream);
      }
      .subtitle { margin: 6px 0 0; font-size: 13.5px; color: #C9C0AE; }

      .tabs {
        display: flex;
        gap: 2px;
        padding: 0 12px;
        border-top: 1px solid rgba(255,255,255,0.08);
      }
      .tabs button {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background: none;
        border: none;
        color: #B9B09C;
        padding: 11px 6px;
        font-size: 13px;
        font-weight: 500;
        border-bottom: 2px solid transparent;
      }
      .tabs button.active {
        color: var(--gold-light);
        border-bottom: 2px solid var(--gold);
      }

      .content { padding: 16px; }
      .footer { text-align: center; font-size: 11.5px; color: var(--ink-soft); padding: 4px 20px 28px; }

      .card {
        background: var(--paper);
        border: 1px solid var(--line);
        border-radius: 10px;
        padding: 18px;
      }
      .section-title {
        font-family: 'Fraunces', serif;
        font-weight: 600;
        font-size: 19px;
        margin: 0 0 14px;
        color: var(--felt);
      }
      .subsection-title {
        font-family: 'Fraunces', serif;
        font-weight: 600;
        font-size: 15.5px;
        margin: 0 0 4px;
        color: var(--felt);
      }
      .hint-muted { font-size: 12px; color: var(--ink-soft); margin: 0 0 10px; }

      .flash {
        background: #E9F2E7;
        color: #2E5C33;
        border: 1px solid #BFDCC0;
        padding: 8px 12px;
        border-radius: 6px;
        font-size: 13.5px;
        margin-bottom: 14px;
      }

      .field { margin-bottom: 16px; }
      .field-label { display: block; font-size: 12.5px; font-weight: 600; color: var(--ink-soft); margin-bottom: 7px; }
      .hint { font-size: 12.5px; color: var(--danger-dark); margin: 0 0 8px; }

      .mayon-app input[type="date"],
      .mayon-app input[type="text"],
      .mayon-app select {
        width: 100%;
        padding: 9px 11px;
        border: 1px solid var(--line);
        border-radius: 7px;
        background: #fff;
        font-size: 14.5px;
        color: var(--ink);
      }

      .chip-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
      .chip {
        border: 1px solid var(--line);
        background: #fff;
        color: var(--ink);
        padding: 7px 13px;
        border-radius: 20px;
        font-size: 13.5px;
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .chip.selected { background: var(--felt); border-color: var(--felt); color: var(--cream); }
      .chip.disabled { opacity: 0.35; cursor: not-allowed; }
      .chip.winner-chip.selected { background: var(--gold); border-color: var(--gold); color: var(--felt-dark); font-weight: 600; }

      .add-player-row { display: flex; gap: 8px; }
      .add-player-row input { flex: 1; }

      .btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 9px 15px;
        border-radius: 7px;
        border: 1px solid transparent;
        font-size: 13.5px;
        font-weight: 600;
        white-space: nowrap;
      }
      .btn-primary { background: var(--felt); color: var(--cream); }
      .btn-primary:disabled { background: #C7C2B4; cursor: not-allowed; }
      .btn-ghost { background: #fff; border-color: var(--line); color: var(--ink); }
      .btn-danger { background: var(--danger); color: #fff; }

      .form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }

      .filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 10px; }
      .filters select { width: auto; min-width: 160px; }

      .segmented {
        display: inline-flex;
        background: #EFE9D8;
        border-radius: 8px;
        padding: 3px;
        gap: 2px;
      }
      .segmented button {
        border: none;
        background: none;
        padding: 7px 12px;
        border-radius: 6px;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--ink-soft);
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .segmented button.active { background: var(--felt); color: var(--cream); }
      .view-switch { margin-bottom: 14px; }

      .filter-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 16px; }
      .period-nav { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink-soft); }
      .period-nav button {
        border: 1px solid var(--line);
        background: #fff;
        border-radius: 6px;
        padding: 4px;
        display: flex;
        color: var(--ink);
      }
      .period-nav button:disabled { opacity: 0.35; cursor: not-allowed; }
      .period-nav span { min-width: 120px; }

      .empty-state { color: var(--ink-soft); font-size: 13.5px; padding: 14px 0; }

      .game-list { list-style: none; margin: 0; padding: 0; }
      .game-row {
        padding: 12px 0;
        border-top: 1px solid var(--line);
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
        flex-wrap: wrap;
      }
      .game-row.editing { display: block; padding: 14px 0; }
      .game-row-main { flex: 1; min-width: 200px; }
      .game-date { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
      .date-day { font-weight: 600; font-size: 13.5px; color: var(--felt); text-transform: capitalize; }
      .type-badge { font-size: 11px; color: var(--ink-soft); background: #EFE9D8; padding: 2px 7px; border-radius: 10px; }
      .game-players { display: flex; flex-wrap: wrap; gap: 6px; }
      .player-pill {
        font-size: 12.5px;
        background: #F1ECDD;
        color: var(--ink);
        padding: 4px 9px;
        border-radius: 20px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .player-pill.winner { background: var(--gold); color: var(--felt-dark); font-weight: 600; }
      .row-actions { display: flex; gap: 4px; }
      .row-actions button { border: 1px solid var(--line); background: #fff; border-radius: 6px; padding: 6px; color: var(--ink-soft); }
      .confirm-row { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--ink-soft); flex-wrap: wrap; }

      .rank-list { list-style: none; margin: 0; padding: 0; }
      .rank-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line); }
      .rank-row:first-child { border-top: none; }
      .rank-num {
        width: 26px; height: 26px; border-radius: 50%;
        background: var(--felt); color: var(--gold-light);
        font-size: 12.5px; font-weight: 700;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
      }
      .rank-info { flex: 1; min-width: 0; }
      .rank-name-line { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 5px; flex-wrap: wrap; }
      .rank-name { font-weight: 600; font-size: 14px; }
      .rank-detail { font-size: 12px; color: var(--ink-soft); white-space: nowrap; }
      .rank-bar-track { height: 7px; background: #EFE9D8; border-radius: 4px; overflow: hidden; }
      .rank-bar-fill { height: 100%; background: linear-gradient(90deg, var(--gold), var(--gold-light)); border-radius: 4px; }

      .breakdown-block { margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--line); }
      .breakdown-table { display: flex; flex-direction: column; font-size: 13px; }
      .breakdown-header, .breakdown-row {
        display: grid;
        grid-template-columns: 1.2fr 1fr 1fr;
        gap: 6px;
        padding: 8px 4px;
      }
      .breakdown-header { font-weight: 600; color: var(--ink-soft); font-size: 11px; border-bottom: 1px solid var(--line); }
      .breakdown-row { border-bottom: 1px solid var(--line); align-items: center; }
      .breakdown-name { font-weight: 600; }
      .breakdown-cell { color: var(--ink); }

      .h2h-table { display: flex; flex-direction: column; font-size: 12.5px; }
      .h2h-header, .h2h-row {
        display: grid;
        grid-template-columns: 1.3fr 0.7fr 1fr 1fr 1fr;
        gap: 4px;
        padding: 9px 4px;
        text-align: center;
      }
      .h2h-header { font-weight: 600; color: var(--ink-soft); border-bottom: 1px solid var(--line); font-size: 11px; }
      .h2h-header span:first-child, .h2h-row .h2h-name { text-align: left; }
      .h2h-row { border-bottom: 1px solid var(--line); }
      .h2h-name { font-weight: 600; }

      @media (max-width: 420px) {
        .header-inner { padding: 18px 14px 14px; }
        .content { padding: 12px; }
        .card { padding: 14px; }
        .h2h-header, .h2h-row { grid-template-columns: 1fr 0.6fr 0.8fr 0.8fr 0.8fr; font-size: 11px; }
        .breakdown-header, .breakdown-row { grid-template-columns: 1fr 0.9fr 0.9fr; font-size: 12px; }
      }
    `}</style>
  );
}
