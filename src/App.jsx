import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowUpRight, Check, Radio, Sparkles, TrendingUp, Users } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import './App.css'

const ZONES = [
  { id: 'auditorium', label: 'Auditorio', icon: '◉', color: 'coral' },
  { id: 'workshop', label: 'Área de trabajo', icon: '✦', color: 'violet' },
  { id: 'cafeteria', label: 'Cafetería', icon: '◒', color: 'mint' },
  { id: 'entrance', label: 'Entrada', icon: '↗', color: 'sun' },
  { id: 'outdoor', label: 'Zona exterior', icon: '☼', color: 'sky' },
]

const EMOTIONS = [
  { id: 'excited', label: 'Emocionado', emoji: '🤩', color: '#ff7657' },
  { id: 'calm', label: 'Tranquilo', emoji: '😌', color: '#57c9a5' },
  { id: 'motivated', label: 'Motivado', emoji: '🔥', color: '#f8b84e' },
  { id: 'nervous', label: 'Nervioso', emoji: '😰', color: '#8b7cff' },
  { id: 'stressed', label: 'Estresado', emoji: '😵', color: '#ef6c9c' },
]

const DEMO_MOODS = [
  { id: 'demo-1', zone: 'auditorium', emotion: 'excited', created_at: new Date().toISOString() },
  { id: 'demo-2', zone: 'auditorium', emotion: 'motivated', created_at: new Date().toISOString() },
  { id: 'demo-3', zone: 'workshop', emotion: 'motivated', created_at: new Date().toISOString() },
  { id: 'demo-4', zone: 'workshop', emotion: 'nervous', created_at: new Date().toISOString() },
  { id: 'demo-5', zone: 'cafeteria', emotion: 'calm', created_at: new Date().toISOString() },
]

function App() {
  const [moods, setMoods] = useState(DEMO_MOODS)
  const [selectedZone, setSelectedZone] = useState('auditorium')
  const [selectedEmotion, setSelectedEmotion] = useState('excited')
  const [isSending, setIsSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [lastMood, setLastMood] = useState(null)
  const [currentTime, setCurrentTime] = useState(() => Date.now())

  useEffect(() => {
    const clock = setInterval(() => setCurrentTime(Date.now()), 30000)
    return () => clearInterval(clock)
  }, [])

  useEffect(() => {
    if (!supabase) return undefined

    let active = true

    async function loadMoods() {
      const { data, error: loadError } = await supabase
        .from('moods')
        .select('id, zone, emotion, created_at')
        .order('created_at', { ascending: false })
        .limit(500)

      if (!active) return
      if (loadError) {
        setError(loadError.message)
        return
      }
      setMoods(data ?? [])
    }

    loadMoods()

    const channel = supabase
      .channel('moodmap-live')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'moods' },
        (payload) => {
          setMoods((current) => {
            if (current.some((mood) => mood.id === payload.new.id)) return current
            return [payload.new, ...current]
          })
          setLastMood(payload.new)
        },
      )
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [])

  const totals = useMemo(() => {
    return EMOTIONS.reduce((result, emotion) => {
      result[emotion.id] = moods.filter((mood) => mood.emotion === emotion.id).length
      return result
    }, {})
  }, [moods])

  const totalMoods = moods.length
  const dominantEmotion = EMOTIONS.reduce(
    (winner, emotion) => (totals[emotion.id] > (totals[winner.id] ?? 0) ? emotion : winner),
    EMOTIONS[0],
  )

  const trend = useMemo(() => {
    const now = currentTime
    const bucketSize = 6 * 60 * 1000
    const buckets = Array.from({ length: 5 }, (_, index) => ({
      label: index === 4 ? 'Ahora' : `-${(4 - index) * 6}m`,
      count: 0,
    }))

    moods.forEach((mood) => {
      const age = now - new Date(mood.created_at).getTime()
      if (age >= 0 && age < bucketSize * buckets.length) {
        const bucketIndex = Math.min(4, Math.floor((buckets.length * bucketSize - age - 1) / bucketSize))
        buckets[bucketIndex].count += 1
      }
    })

    const recent = buckets[4].count
    const previous = buckets.slice(0, 4).reduce((sum, bucket) => sum + bucket.count, 0)
    const direction = recent > previous / 4 ? 'subiendo' : recent < previous / 4 ? 'bajando' : 'estable'
    return { buckets, max: Math.max(1, ...buckets.map((bucket) => bucket.count)), recent, direction }
  }, [moods, currentTime])

  function getZoneMoods(zoneId) {
    return moods.filter((mood) => mood.zone === zoneId)
  }

  function getDominantMood(zoneMoods) {
    if (!zoneMoods.length) return null
    return EMOTIONS.reduce((winner, emotion) => {
      const winnerCount = zoneMoods.filter((mood) => mood.emotion === winner.id).length
      const emotionCount = zoneMoods.filter((mood) => mood.emotion === emotion.id).length
      return emotionCount > winnerCount ? emotion : winner
    }, EMOTIONS[0])
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSending(true)
    const newMood = {
      zone: selectedZone,
      emotion: selectedEmotion,
      created_at: new Date().toISOString(),
    }

    if (!supabase) {
      const localMood = { ...newMood, id: `local-${Date.now()}` }
      setMoods((current) => [localMood, ...current])
      setLastMood(localMood)
      setSent(true)
      setTimeout(() => setSent(false), 1800)
      setIsSending(false)
      return
    }

    const { data, error: insertError } = await supabase
      .from('moods')
      .insert(newMood)
      .select()
      .single()

    if (insertError) {
      setError(insertError.message)
    } else {
      setSent(true)
      setLastMood(data)
      setTimeout(() => setSent(false), 1800)
    }
    setIsSending(false)
  }

  const lastMoodEmotion = lastMood ? EMOTIONS.find((emotion) => emotion.id === lastMood.emotion) : null
  const lastMoodZone = lastMood ? ZONES.find((zone) => zone.id === lastMood.zone) : null

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="MoodMap inicio">
          <span className="brand-mark"><Sparkles size={18} /></span>
          <span>MoodMap</span>
        </a>
        <div className="live-pill"><span className="pulse-dot" /> Live event</div>
      </header>

      <section className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-line" /> BUILDER DAY · EN VIVO</p>
          <h1>¿Cómo se siente<br /><em>este lugar?</em></h1>
          <p className="hero-description">Una instantánea anónima de la energía colectiva. Comparte tu mood y mira cómo cambia el ambiente en tiempo real.</p>
          <div className="hero-stats">
            <div><strong>{totalMoods}</strong><span>moods compartidos</span></div>
            <div><strong>{ZONES.length}</strong><span>zonas activas</span></div>
          </div>
        </div>
        <div className="hero-orbit" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="orbit-center"><Sparkles size={28} /></div>
          <span className="orbit-emoji emoji-one">🤩</span>
          <span className="orbit-emoji emoji-two">🔥</span>
          <span className="orbit-emoji emoji-three">😌</span>
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="share-card card">
          <div className="card-heading">
            <div><span className="section-number">01</span><h2>Comparte tu mood</h2></div>
            <Radio size={20} />
          </div>
          <form onSubmit={handleSubmit}>
            <label>¿Dónde estás?</label>
            <div className="zone-grid">
              {ZONES.map((zone) => (
                <button
                  className={`zone-option ${selectedZone === zone.id ? 'selected' : ''}`}
                  key={zone.id}
                  type="button"
                  onClick={() => setSelectedZone(zone.id)}
                >
                  <span className={`zone-icon ${zone.color}`}>{zone.icon}</span>
                  <span>{zone.label}</span>
                  {selectedZone === zone.id && <Check className="check-icon" size={15} />}
                </button>
              ))}
            </div>

            <label>¿Cómo te sientes?</label>
            <div className="emotion-grid">
              {EMOTIONS.map((emotion) => (
                <button
                  className={`emotion-option ${selectedEmotion === emotion.id ? 'selected' : ''}`}
                  key={emotion.id}
                  type="button"
                  onClick={() => setSelectedEmotion(emotion.id)}
                  style={{ '--emotion-color': emotion.color }}
                >
                  <span>{emotion.emoji}</span>
                  <small>{emotion.label}</small>
                </button>
              ))}
            </div>

            <button className={`submit-button ${sent ? 'success' : ''}`} disabled={isSending} type="submit">
              {sent ? <><Check size={18} /> Mood compartido</> : <>{isSending ? 'Compartiendo…' : 'Compartir mi mood'} <ArrowUpRight size={18} /></>}
            </button>
            {error && <p className="error-message">No pudimos guardar tu mood. Revisa la configuración de Supabase.</p>}
            <p className="privacy-note">Anónimo por diseño · No guardamos tu identidad ni ubicación exacta.</p>
          </form>
        </div>

        <div className="map-card card">
          <div className="card-heading map-heading">
            <div><span className="section-number">02</span><h2>El clima emocional</h2></div>
            <span className="live-label"><span className="pulse-dot" /> actualizando</span>
          </div>
          <div className="dominant-banner">
            <div className="dominant-emoji">{dominantEmotion.emoji}</div>
            <div><span>La energía dominante</span><strong>{dominantEmotion.label}</strong></div>
            <span className="dominant-total">{totals[dominantEmotion.id]} votos</span>
          </div>
          <div className="zone-list">
            {ZONES.map((zone) => {
              const zoneMoods = getZoneMoods(zone.id)
              const dominant = getDominantMood(zoneMoods)
              return (
                <div className={`zone-row ${lastMood?.zone === zone.id ? 'just-updated' : ''}`} key={zone.id}>
                  <div className={`zone-icon ${zone.color}`}>{zone.icon}</div>
                  <div className="zone-name"><strong>{zone.label}</strong><span>{zoneMoods.length ? `${zoneMoods.length} ${zoneMoods.length === 1 ? 'mood' : 'moods'}` : 'Sin datos todavía'}</span></div>
                  {dominant ? <><span className="zone-mood">{dominant.emoji}</span><div className="zone-bar"><span style={{ width: `${Math.min(100, Math.max(22, (zoneMoods.length / Math.max(totalMoods, 1)) * 100))}%`, background: dominant.color }} /></div></> : <span className="zone-empty">—</span>}
                </div>
              )
            })}
          </div>
          {lastMoodEmotion && lastMoodZone && <div className="live-toast"><span>{lastMoodEmotion.emoji}</span><span>Alguien en <strong>{lastMoodZone.label}</strong> se siente {lastMoodEmotion.label.toLowerCase()}</span></div>}
        </div>
      </section>

      <section className="trend-card card">
        <div className="trend-intro">
          <div className="card-heading">
            <div><span className="section-number">03</span><h2>La energía en movimiento</h2></div>
            <TrendingUp size={20} />
          </div>
          <p>Actividad emocional durante los últimos 30 minutos.</p>
          <div className="trend-highlight"><strong>{trend.recent}</strong><span>moods ahora</span><small>La energía está {trend.direction}</small></div>
        </div>
        <div className="trend-chart" aria-label="Actividad emocional de los últimos 30 minutos">
          {trend.buckets.map((bucket) => (
            <div className="trend-column" key={bucket.label}>
              <span className="trend-value">{bucket.count || ''}</span>
              <div className="trend-bar-track"><i style={{ height: `${Math.max(8, (bucket.count / trend.max) * 100)}%` }} /></div>
              <small>{bucket.label}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="emotion-summary">
        <div className="summary-intro"><Users size={18} /><span>La comunidad está sintiendo</span></div>
        <div className="summary-list">
          {EMOTIONS.map((emotion) => (
            <div className="summary-item" key={emotion.id}><span>{emotion.emoji}</span><div className="summary-bar"><i style={{ width: `${totalMoods ? Math.max(5, (totals[emotion.id] / totalMoods) * 100) : 5}%`, background: emotion.color }} /></div><strong>{totals[emotion.id]}</strong></div>
          ))}
        </div>
      </section>

      <footer className="footer"><span><Activity size={15} /> Powered by Supabase Realtime</span><span>{isSupabaseConfigured ? 'Connected to the live room' : 'Demo mode · add Supabase key to connect'}</span></footer>
    </main>
  )
}

export default App
