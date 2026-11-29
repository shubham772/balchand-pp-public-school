import { useCallback, useEffect, useState } from 'react'
import { PUBLIC_COPY_DEFAULTS } from './public-content'
import './PublicCms.css'

const categories = ['exam', 'holiday', 'event', 'admission']
const groups = {
  home: 'Home page',
  about: 'About page',
  academics: 'Academics page',
  admissions: 'Admissions page',
  faculty: 'Faculty page',
  gallery: 'Gallery page',
  news: 'Notices page',
  contact: 'Contact page',
}
const managedKeys = new Set([
  'profile.name', 'profile.address', 'profile.timings', 'home.heroEyebrow',
  'home.heroDescription', 'about.storyText', 'about.principalName', 'about.principalText',
])

function messageOf(error) {
  return error?.message || 'Something went wrong. Please try again.'
}

function titleOf(key) {
  return key.split('.')[1].replace(/([A-Z])/g, ' $1').replace(/^./, letter => letter.toUpperCase())
}

export default function PublicCms({ supabase }) {
  const [settings, setSettings] = useState(null)
  const [notices, setNotices] = useState([])
  const [staff, setStaff] = useState([])
  const [noticeForm, setNoticeForm] = useState({ title: '', category: 'event', content: '', is_pinned: false })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    const [siteResult, noticeResult, staffResult] = await Promise.all([
      supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('notices').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id,full_name,role,is_active,assigned_class,public_title,qualification').in('role', ['teacher','principal']).order('full_name'),
    ])
    const failed = [siteResult, noticeResult, staffResult].find(result => result.error)
    if (failed) setError(messageOf(failed.error))
    else setError('')
    if (siteResult.data) setSettings({
      ...siteResult.data,
      public_content: siteResult.data.public_content && typeof siteResult.data.public_content === 'object' && !Array.isArray(siteResult.data.public_content) ? siteResult.data.public_content : {},
      highlights: Array.isArray(siteResult.data.highlights) ? siteResult.data.highlights : [],
      academics: Array.isArray(siteResult.data.academics) ? siteResult.data.academics : [],
      gallery_images: Array.isArray(siteResult.data.gallery_images) ? siteResult.data.gallery_images : [],
    })
    if (Array.isArray(noticeResult.data)) setNotices(noticeResult.data)
    if (Array.isArray(staffResult.data)) setStaff(staffResult.data)
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    Promise.resolve().then(load).catch(cause => {
      setError(messageOf(cause))
      setLoading(false)
    })
  }, [load])

  function updateSetting(key, value) {
    setSettings(current => ({ ...current, [key]: value }))
  }

  function updateCopy(key, value) {
    setSettings(current => ({ ...current, public_content: { ...current.public_content, [key]: value } }))
  }

  function updateList(name, index, key, value) {
    setSettings(current => ({
      ...current,
      [name]: current[name].map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item),
    }))
  }

  async function saveSettings(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    const values = {
      hero_title: settings.hero_title || '',
      hero_subtitle: settings.hero_subtitle || '',
      admission_open: Boolean(settings.admission_open),
      phone: settings.phone || '',
      whatsapp: settings.whatsapp || '',
      email: settings.email || '',
      address: settings.address || '',
      timings: settings.timings || '',
      principal_name: settings.principal_name || '',
      principal_message: settings.principal_message || '',
      about_text: settings.about_text || '',
      public_content: settings.public_content,
      highlights: settings.highlights,
      academics: settings.academics,
      gallery_images: settings.gallery_images.filter(item => item.url?.trim()).map(item => ({
        ...item,
        url: item.url.trim(),
        caption: item.caption?.trim() || '',
        alt_text: item.alt_text?.trim() || item.caption?.trim() || 'School gallery photo',
      })),
    }
    try {
      const { error: saveError } = await supabase.from('site_settings').update(values).eq('id', 1)
      if (saveError) throw saveError
      setMessage('Public school content saved.')
      await load()
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setSaving(false)
    }
  }

  async function addNotice(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    try {
      const { error: saveError } = await supabase.from('notices').insert({
        ...noticeForm,
        title: noticeForm.title.trim(),
        content: noticeForm.content.trim(),
      })
      if (saveError) throw saveError
      setNoticeForm({ title: '', category: 'event', content: '', is_pinned: false })
      setMessage('Notice published.')
      await load()
    } catch (cause) {
      setError(messageOf(cause))
    }
  }

  async function updateNotice(id, values) {
    setError('')
    setMessage('')
    try {
      const { error: saveError } = await supabase.from('notices').update(values).eq('id', id)
      if (saveError) throw saveError
      setMessage('Notice updated.')
      await load()
    } catch (cause) {
      setError(messageOf(cause))
    }
  }

  async function updateFaculty(person, values) {
    setError('')
    setMessage('')
    try {
      const { error: saveError } = await supabase.from('profiles').update(values).eq('id', person.id)
      if (saveError) throw saveError
      setMessage('Public staff profile updated.')
      await load()
    } catch (cause) {
      setError(messageOf(cause))
    }
  }

  if (loading) return <main className="main-content"><div className="loading-line">Loading public website settings…</div></main>
  if (!settings) return <main className="main-content"><div className="notice error">{error || 'Site settings are not available. Run the Supabase schema before using the CMS.'}</div><button className="button secondary" onClick={load}>Try again</button></main>

  const copyKeys = Object.keys(PUBLIC_COPY_DEFAULTS).filter(key => !managedKeys.has(key))
  const groupedKeys = copyKeys.reduce((result, key) => {
    const group = key.split('.')[0]
    ;(result[group] ||= []).push(key)
    return result
  }, {})
  const copyValue = key => settings.public_content[key] ?? PUBLIC_COPY_DEFAULTS[key]

  return <div className="public-cms">
    <header className="page-heading">
      <div><span className="eyebrow">WEBSITE CONTENT</span><h1>Public website CMS</h1><p>Update the pages visitors see without changing application code.</p></div>
      <button className="button secondary" onClick={() => load()}>↻ Refresh</button>
    </header>
    {error && <div className="notice error" role="alert">{error}</div>}
    {message && <div className="notice success" role="status">{message}</div>}
    <form onSubmit={saveSettings}>
      <section className="panel">
        <div className="panel-heading"><div><h2>School profile</h2><p>Contact details, admissions status and shared page copy.</p></div></div>
        <div className="form-grid cms-settings-grid">
          <label className="field">School name<input required value={settings.hero_title || ''} onChange={event => updateSetting('hero_title', event.target.value)} /></label>
          <label className="field">Admissions status<select value={String(settings.admission_open)} onChange={event => updateSetting('admission_open', event.target.value === 'true')}><option value="true">Admissions open</option><option value="false">Admissions closed</option></select></label>
          <label className="field span-2">Home page introduction<textarea rows="2" value={settings.hero_subtitle || ''} onChange={event => updateSetting('hero_subtitle', event.target.value)} /></label>
          <label className="field span-2">School address<input value={settings.address || ''} onChange={event => updateSetting('address', event.target.value)} /></label>
          <label className="field">Phone<input type="tel" value={settings.phone || ''} onChange={event => updateSetting('phone', event.target.value)} /></label>
          <label className="field">WhatsApp number (digits with country code)<input value={settings.whatsapp || ''} onChange={event => updateSetting('whatsapp', event.target.value)} /></label>
          <label className="field">Email<input type="email" value={settings.email || ''} onChange={event => updateSetting('email', event.target.value)} /></label>
          <label className="field">School timings<input value={settings.timings || ''} onChange={event => updateSetting('timings', event.target.value)} /></label>
          <label className="field">Principal display name<input value={settings.principal_name || ''} onChange={event => updateSetting('principal_name', event.target.value)} /></label>
          <label className="field span-2">Principal’s message<textarea rows="3" value={settings.principal_message || ''} onChange={event => updateSetting('principal_message', event.target.value)} /></label>
          <label className="field span-2">About the school<textarea rows="3" value={settings.about_text || ''} onChange={event => updateSetting('about_text', event.target.value)} /></label>
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><h2>Page copy</h2><p>Edit headlines and descriptions across the public pages.</p></div></div>
        {Object.entries(groupedKeys).map(([group, keys]) => <details className="cms-copy-group" key={group}>
          <summary>{groups[group] || group}<span>{keys.length} fields</span></summary>
          <div className="form-grid cms-settings-grid">
            {keys.map(key => {
              const value = copyValue(key)
              const multiline = value.length > 95 || /Text|Description|Message/i.test(key)
              return <label className={`field ${multiline ? 'span-2' : ''}`} key={key}>{titleOf(key)}
                {multiline
                  ? <textarea rows="3" value={value} onChange={event => updateCopy(key, event.target.value)} />
                  : <input value={value} onChange={event => updateCopy(key, event.target.value)} />}
              </label>
            })}
          </div>
        </details>)}
      </section>

      <section className="panel">
        <div className="panel-heading"><div><h2>School highlights</h2><p>Highlights shown on the home page.</p></div><button className="button secondary" type="button" onClick={() => updateSetting('highlights', [...settings.highlights, { title: '', description: '' }])}>Add highlight</button></div>
        {settings.highlights.map((item, index) => <div className="cms-list-editor" key={`highlight-${index}`}>
          <label className="field">Title<input value={item.title || ''} onChange={event => updateList('highlights', index, 'title', event.target.value)} /></label>
          <label className="field">Description<input value={item.description || ''} onChange={event => updateList('highlights', index, 'description', event.target.value)} /></label>
          <button className="text-button danger-text" type="button" onClick={() => updateSetting('highlights', settings.highlights.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}
      </section>

      <section className="panel">
        <div className="panel-heading"><div><h2>Academic levels</h2><p>Class groups displayed on the academics page.</p></div><button className="button secondary" type="button" onClick={() => updateSetting('academics', [...settings.academics, { level: '', classes: '', description: '' }])}>Add level</button></div>
        {settings.academics.map((item, index) => <div className="cms-list-editor cms-three-columns" key={`academic-${index}`}>
          <label className="field">Level<input value={item.level || ''} onChange={event => updateList('academics', index, 'level', event.target.value)} /></label>
          <label className="field">Classes<input value={item.classes || ''} onChange={event => updateList('academics', index, 'classes', event.target.value)} /></label>
          <label className="field">Description<input value={item.description || ''} onChange={event => updateList('academics', index, 'description', event.target.value)} /></label>
          <button className="text-button danger-text" type="button" onClick={() => updateSetting('academics', settings.academics.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}
      </section>

      <section className="panel">
        <div className="panel-heading"><div><h2>Gallery images</h2><p>Use a publicly accessible image URL. Images are not uploaded to Supabase Storage.</p></div><button className="button secondary" type="button" onClick={() => updateSetting('gallery_images', [...settings.gallery_images, { url: '', category: 'Campus', caption: '', alt_text: '' }])}>Add image</button></div>
        {settings.gallery_images.map((item, index) => <div className="cms-list-editor cms-gallery-editor" key={`gallery-${index}`}>
          <label className="field">Image URL<input type="url" placeholder="https://…" value={item.url || ''} onChange={event => updateList('gallery_images', index, 'url', event.target.value)} /></label>
          <label className="field">Category<select value={item.category || 'Campus'} onChange={event => updateList('gallery_images', index, 'category', event.target.value)}>{['Campus','Classrooms','Morning Assembly','Sports & Events'].map(category => <option key={category}>{category}</option>)}</select></label>
          <label className="field">Caption<input value={item.caption || ''} onChange={event => updateList('gallery_images', index, 'caption', event.target.value)} /></label>
          <label className="field">Alt text<input value={item.alt_text || ''} onChange={event => updateList('gallery_images', index, 'alt_text', event.target.value)} /></label>
          <button className="text-button danger-text" type="button" onClick={() => updateSetting('gallery_images', settings.gallery_images.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}
      </section>

      <div className="cms-save-row"><button className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save website content'}</button></div>
    </form>

    <section className="panel">
      <div className="panel-heading"><div><h2>Notices</h2><p>Publish, pin or archive school announcements.</p></div></div>
      <form className="cms-notice-form" onSubmit={addNotice}>
        <label className="field">Title<input required maxLength="160" value={noticeForm.title} onChange={event => setNoticeForm({ ...noticeForm, title: event.target.value })} /></label>
        <label className="field">Category<select value={noticeForm.category} onChange={event => setNoticeForm({ ...noticeForm, category: event.target.value })}>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="field cms-notice-content">Details<textarea required maxLength="2000" rows="2" value={noticeForm.content} onChange={event => setNoticeForm({ ...noticeForm, content: event.target.value })} /></label>
        <label className="cms-checkbox"><input type="checkbox" checked={noticeForm.is_pinned} onChange={event => setNoticeForm({ ...noticeForm, is_pinned: event.target.checked })} /> Pin notice</label>
        <button className="button primary">Publish notice</button>
      </form>
      <div className="table-scroll"><table><thead><tr><th>Title</th><th>Category</th><th>Published</th><th>Pinned</th><th>Actions</th></tr></thead><tbody>
        {notices.map(item => <tr key={item.id}><td><strong>{item.title}</strong><small className="table-sub">{item.content}</small></td><td className="capitalize">{item.category}</td><td><span className={`status-pill ${item.is_active ? 'good' : 'muted-pill'}`}>{item.is_active ? 'Published' : 'Archived'}</span></td><td>{item.is_pinned ? 'Yes' : 'No'}</td><td><button className="text-button" onClick={() => updateNotice(item.id, { is_pinned: !item.is_pinned })}>{item.is_pinned ? 'Unpin' : 'Pin'}</button><button className="text-button" onClick={() => updateNotice(item.id, { is_active: !item.is_active })}>{item.is_active ? 'Archive' : 'Publish'}</button></td></tr>)}
      </tbody></table>{!notices.length && <div className="empty-state"><strong>No notices yet</strong><p>New announcements will appear here.</p></div>}</div>
    </section>

    <section className="panel">
      <div className="panel-heading"><div><h2>Public faculty profiles</h2><p>Only active teachers and principals appear in the public directory.</p></div></div>
      <div className="cms-faculty-grid">{staff.map(person => <FacultyEditor key={person.id} person={person} onSave={updateFaculty} />)}</div>
      {!staff.length && <div className="empty-state"><strong>No active faculty profiles</strong><p>Activate staff accounts in Staff & teachers to list them publicly.</p></div>}
    </section>
  </div>
}

function FacultyEditor({ person, onSave }) {
  return <form className="cms-faculty-card" onSubmit={event => {
    event.preventDefault()
    onSave(person, Object.fromEntries(new FormData(event.currentTarget)))
  }}>
    <strong>{person.full_name || 'Staff member'}</strong><span className="badge">{person.role}</span>
    <label className="field">Public title<input name="public_title" defaultValue={person.public_title || ''} /></label>
    <label className="field">Qualification<input name="qualification" defaultValue={person.qualification || ''} /></label>
    <button className="button secondary">Save profile</button>
  </form>
}
