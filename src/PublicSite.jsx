import { useEffect, useMemo, useState } from 'react'
import { PUBLIC_COPY_DEFAULTS } from './public-content'
import './PublicSite.css'

const navigation = [
  ['/','Home'], ['/about','About Us'], ['/academics','Academics'],
  ['/admissions','Admissions'], ['/notices','Notices'], ['/faculty','Faculty'],
  ['/gallery','Gallery'], ['/contact','Contact'],
]

const fallbackHighlights = [
  { title: 'Nursery to Class 8', description: 'A learning journey from early years through middle school.' },
  { title: 'A disciplined campus', description: 'A structured school day with a focus on learning and care.' },
  { title: 'Affordable rural education', description: 'Learning opportunities rooted in the local community.' },
]

const fallbackNotices = [{
  id: 'admissions-open',
  title: 'Admissions Open',
  category: 'admission',
  content: 'Enquiries are welcome for Nursery to Class 8. Contact the school office to confirm current availability.',
  is_pinned: true,
  created_at: '',
}]

const staticFaculty = [
  { id: 'principal-office', full_name: 'Principal’s Office', role: 'principal', public_title: 'School leadership', qualification: '' },
  { id: 'teaching-team', full_name: 'Teaching Team', role: 'teacher', public_title: 'Teaching faculty', qualification: '' },
]

const galleryCategories = ['Campus', 'Classrooms', 'Morning Assembly', 'Sports & Events']

function safeImageUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

function schoolLinks(settings) {
  const phoneValue = String(settings.phone || '').trim()
  const phoneDigits = phoneValue.replace(/\D/g, '')
  const phone = ['9000000000', '919000000000'].includes(phoneDigits) ? '' : phoneValue
  const whatsappDigits = String(settings.whatsapp || '').replace(/\D/g, '')
  const whatsapp = whatsappDigits === '919000000000' ? '' : whatsappDigits
  const emailValue = String(settings.email || '').trim()
  return {
    phone,
    email: /^info@balchandpppublicschool\.in$/i.test(emailValue) ? '' : emailValue,
    telephone: phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '',
    whatsapp: whatsapp ? `https://wa.me/${whatsapp}` : '',
  }
}

function displayContent(settings) {
  const savedCopy = settings?.public_content && typeof settings.public_content === 'object' && !Array.isArray(settings.public_content)
    ? settings.public_content
    : {}
  const content = { ...PUBLIC_COPY_DEFAULTS }
  for (const [key, value] of Object.entries(savedCopy)) {
    if (Object.hasOwn(content, key) && typeof value === 'string' && value.trim()) content[key] = value.trim()
  }
  const principalName = String(settings?.principal_name || '').trim()
  const verifiedPrincipal = principalName && principalName !== 'Shri Rajesh Kumar'
  const direct = {
    'profile.name': settings?.hero_title,
    'profile.address': settings?.address,
    'profile.timings': settings?.timings,
    'home.heroEyebrow': settings?.admission_open === false ? 'Welcome to our school' : 'Admissions Open',
    'home.heroDescription': settings?.hero_subtitle,
    'about.storyText': settings?.about_text,
    'about.principalName': verifiedPrincipal ? principalName : '',
    'about.principalText': verifiedPrincipal ? settings?.principal_message : '',
  }
  for (const [key, value] of Object.entries(direct)) {
    if (typeof value === 'string' && value.trim()) content[key] = value.trim()
  }
  if (!verifiedPrincipal) {
    content['about.principalName'] = PUBLIC_COPY_DEFAULTS['about.principalName']
    content['about.principalText'] = PUBLIC_COPY_DEFAULTS['about.principalText']
  }
  if (String(settings?.hero_subtitle || '').toLowerCase().includes('since our founding')) {
    content['home.heroDescription'] = PUBLIC_COPY_DEFAULTS['home.heroDescription']
  }
  content['academics.timings'] = content['academics.timings'] || content['profile.timings']
  return content
}

function NoticeCard({ notice }) {
  const category = String(notice.category || 'event').toLowerCase()
  return <article className="pub-notice-card">
    <span className="pub-tag">{category}</span>
    <h3>{notice.title}</h3>
    <p>{notice.content || notice.description}</p>
    <small>{notice.created_at ? new Date(notice.created_at).toLocaleDateString('en-IN') : 'School notice'}</small>
  </article>
}

function PublicHeader({ currentPath, content }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const brand = content['profile.name'].split(' Public School')[0]
  return <>
    <div className="pub-topline">
      <span>{content['profile.timings']}</span>
      <span>{content['profile.address']}</span>
    </div>
    <header className="pub-header">
      <a className="pub-brand" href="/" aria-label={content['profile.name']}>
        <span className="pub-brand-mark">B</span>
        <span><strong>{brand}</strong><small>PUBLIC SCHOOL</small></span>
      </a>
      <button className="pub-menu-button" type="button" aria-expanded={menuOpen} aria-label="Toggle navigation" onClick={() => setMenuOpen(!menuOpen)}>
        <span /><span /><span />
      </button>
      <nav className={`pub-nav${menuOpen ? ' open' : ''}`} aria-label="Main navigation">
        {navigation.map(([href, label]) => <a key={href} href={href} className={currentPath === href ? 'active' : ''} onClick={() => setMenuOpen(false)}>{label}</a>)}
      </nav>
      <a className="pub-login-link" href="/login">Staff Login <span aria-hidden="true">↗</span></a>
    </header>
  </>
}

function PublicFooter({ content, settings }) {
  const links = schoolLinks(settings)
  return <footer className="pub-footer">
    <div className="pub-footer-inner">
      <div>
        <a className="pub-brand pub-footer-brand" href="/"><span className="pub-brand-mark">B</span><span><strong>{content['profile.name']}</strong><small>Learning, growing, belonging.</small></span></a>
        <p>{content['profile.address']}</p>
      </div>
      <div className="pub-footer-links">
        <strong>Explore</strong>
        {navigation.slice(1, 5).map(([href, label]) => <a key={href} href={href}>{label}</a>)}
      </div>
      <div className="pub-footer-links">
        <strong>Get in touch</strong>
        <span>{content['profile.timings']}</span>
        {links.phone && <a href={links.telephone}>{links.phone}</a>}
        {links.whatsapp && <a href={links.whatsapp} target="_blank" rel="noreferrer">WhatsApp the school</a>}
      </div>
    </div>
    <div className="pub-footer-bottom">© {new Date().getFullYear()} {content['profile.name']}</div>
  </footer>
}

function PageIntro({ eyebrow, title, description }) {
  return <section className="pub-page-intro"><span className="pub-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></section>
}

function HomePage({ content, notices, highlights, links }) {
  const pinned = notices.filter(item => item.is_pinned).slice(0, 3)
  const featured = pinned.length ? pinned : notices.slice(0, 3)
  return <>
    <section className="pub-hero">
      <div className="pub-hero-copy">
        <span className="pub-eyebrow pub-eyebrow-light"><i />{content['home.heroEyebrow']}</span>
        <h1>{content['home.heroTitle']} <em>{content['home.heroHighlight']}</em></h1>
        <p>{content['home.heroDescription']}</p>
        <div className="pub-actions">
          <a className="pub-button pub-button-light" href="/admissions">Enquire about admission <span>→</span></a>
          {links.whatsapp && <a className="pub-button pub-button-outline" href={links.whatsapp} target="_blank" rel="noreferrer">WhatsApp us</a>}
          {links.phone && <a className="pub-button pub-button-outline" href={links.telephone}>Call school</a>}
        </div>
        <div className="pub-hero-meta"><span>Nursery to Class 8</span><b>·</b><span>Monday–Saturday</span><b>·</b><span>8:00 AM–1:30 PM</span></div>
      </div>
      <div className="pub-hero-art" aria-hidden="true">
        <div className="pub-art-sun" /><div className="pub-art-cloud cloud-one" /><div className="pub-art-cloud cloud-two" />
        <div className="pub-school-illustration"><div className="pub-school-roof" /><div className="pub-school-building"><div className="pub-school-sign">B P P S</div><div className="pub-school-windows"><i /><i /><i /></div><div className="pub-school-door" /></div></div>
        <div className="pub-art-ground" />
      </div>
      <div className="pub-hero-shape shape-one" /><div className="pub-hero-shape shape-two" />
    </section>
    <section className="pub-section pub-welcome">
      <div><span className="pub-eyebrow">A warm welcome</span><h2>{content['home.welcomeTitle']}</h2><p>{content['home.welcomeDescription']}</p><a className="pub-text-link" href="/about">Discover our school <span>→</span></a></div>
      <div className="pub-welcome-note"><span className="pub-note-mark">“</span><p>{content['about.principalText']}</p><strong>{content['about.principalName']}</strong><small>{content['about.principalTitle']}</small></div>
    </section>
    <section className="pub-section pub-highlight-section">
      <div className="pub-section-heading"><div><span className="pub-eyebrow">Why families choose us</span><h2>{content['home.featuresTitle']}</h2></div><a className="pub-text-link" href="/academics">Explore academics <span>→</span></a></div>
      <div className="pub-highlight-grid">{highlights.slice(0, 3).map((item, index) => <article className="pub-highlight" key={`${item.title}-${index}`}><span className={`pub-highlight-icon icon-${index + 1}`}>{['01','02','03'][index]}</span><h3>{item.title}</h3><p>{item.description}</p></article>)}</div>
    </section>
    <section className="pub-section pub-notice-section">
      <div className="pub-section-heading"><div><span className="pub-eyebrow">Stay informed</span><h2>{content['home.noticeTitle']}</h2></div><a className="pub-text-link" href="/notices">All notices <span>→</span></a></div>
      {featured.length ? <div className="pub-notice-grid">{featured.map(item => <NoticeCard key={item.id} notice={item} />)}</div> : <p className="pub-empty-copy">There are no current notices.</p>}
    </section>
    <section className="pub-cta-band"><div><span className="pub-eyebrow pub-eyebrow-light">Admissions</span><h2>{content['home.admissionTitle']}</h2><p>{content['home.admissionText']}</p></div><a className="pub-button pub-button-light" href="/admissions">Start an enquiry <span>→</span></a></section>
  </>
}

function AboutPage({ content }) {
  const facilities = ['about.facilityLibrary','about.facilityComputerScience','about.facilityPlayground','about.facilityWater','about.facilityTransport']
  return <>
    <PageIntro eyebrow="About us" title={content['about.heroTitle']} description={content['about.heroDescription']} />
    <section className="pub-section pub-story-grid"><div><span className="pub-eyebrow">Our story</span><h2>A school shaped by its community</h2><p>{content['about.storyText']}</p></div><div className="pub-values"><article><span>01</span><h3>{content['about.visionTitle']}</h3><p>{content['about.visionText']}</p></article><article><span>02</span><h3>{content['about.missionTitle']}</h3><p>{content['about.missionText']}</p></article></div></section>
    <section className="pub-section pub-principal-panel"><div className="pub-principal-avatar">B</div><div><span className="pub-eyebrow">Principal’s desk</span><h2>{content['about.principalTitle']}</h2><p>{content['about.principalText']}</p><strong>{content['about.principalName']}</strong></div></section>
    <section className="pub-section"><div className="pub-section-heading"><div><span className="pub-eyebrow">Campus life</span><h2>{content['about.facilitiesTitle']}</h2></div></div><div className="pub-facility-grid">{facilities.map((key, index) => <article key={key}><span>{['01','02','03','04','05'][index]}</span><h3>{content[key]}</h3></article>)}</div></section>
  </>
}

function AcademicsPage({ content, academics }) {
  const levels = academics?.length ? academics : [
    { level: content['academics.earlyTitle'], classes: 'Nursery, LKG, UKG', description: content['academics.earlyText'] },
    { level: content['academics.primaryTitle'], classes: 'Class 1 – Class 5', description: content['academics.primaryText'] },
    { level: content['academics.middleTitle'], classes: 'Class 6 – Class 8', description: content['academics.middleText'] },
  ]
  return <>
    <PageIntro eyebrow="Academics" title={content['academics.heroTitle']} description={content['academics.heroDescription']} />
    <section className="pub-section"><div className="pub-section-heading"><div><span className="pub-eyebrow">Our learning programme</span><h2>{content['academics.programTitle']}</h2><p>{content['academics.programText']}</p></div></div><div className="pub-level-grid">{levels.map((item, index) => <article key={`${item.level}-${index}`}><span className="pub-level-number">0{index + 1}</span><h3>{item.level}</h3><strong>{item.classes}</strong><p>{item.description}</p></article>)}</div></section>
    <section className="pub-section pub-academic-info"><article><span className="pub-eyebrow">Beyond the classroom</span><h2>Curiosity, creativity and participation</h2><p>{content['academics.coCurricularText']}</p></article><article><span className="pub-eyebrow">Assessment</span><h2>Learning progress</h2><p>{content['academics.examPatternText']}</p></article></section>
    <section className="pub-hours-card"><div><span className="pub-eyebrow">Monday to Saturday</span><h2>{content['academics.dayTitle']}</h2></div><strong>{content['academics.timings'] || content['profile.timings']}</strong></section>
  </>
}

function AdmissionsPage({ content, settings, supabase }) {
  const [form, setForm] = useState({ student_name: '', applying_class: '', parent_name: '', phone: '', village_address: '', email: '', message: '' })
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const links = schoolLinks(settings)
  const documents = [1,2,3,4,5].map(index => content[`admissions.document${index}`])
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setFeedback(null)
    if (!supabase) {
      setFeedback({ type: 'error', text: 'Online enquiries are temporarily unavailable. Please contact the school office.' })
      setBusy(false)
      return
    }
    try {
      const { error } = await supabase.from('admission_enquiries').insert({
        ...form,
        student_name: form.student_name.trim(),
        parent_name: form.parent_name.trim(),
        phone: form.phone.trim(),
        village_address: form.village_address.trim(),
        email: form.email.trim() || null,
        academic_year: String(new Date().getFullYear()),
      })
      if (error) throw error
      setForm({ student_name: '', applying_class: '', parent_name: '', phone: '', village_address: '', email: '', message: '' })
      setFeedback({ type: 'success', text: 'Thank you. Your admission enquiry has been sent to the school.' })
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'We could not submit your enquiry. Please try again or contact the school.' })
    } finally {
      setBusy(false)
    }
  }
  return <>
    <PageIntro eyebrow="Admissions" title={content['admissions.heroTitle']} description={content['admissions.heroDescription']} />
    <section className="pub-section pub-admission-summary"><article><span className="pub-eyebrow">Eligibility</span><h2>Find the right class</h2><p>{content['admissions.eligibilityText']}</p></article><article><span className="pub-eyebrow">Fees</span><h2>Clear information</h2><p>{content['admissions.feeText']}</p></article></section>
    <section className="pub-section pub-admission-details"><div><span className="pub-eyebrow">Before you apply</span><h2>{content['admissions.documentsTitle']}</h2><ul className="pub-check-list">{documents.map((item, index) => <li key={index}><span>✓</span>{item}</li>)}</ul><p className="pub-small-note">Please confirm the current requirements with the school office.</p></div>
      <form className="pub-form-card" onSubmit={submit}><span className="pub-eyebrow">We’ll be in touch</span><h2>{content['admissions.formTitle']}</h2><p>{content['admissions.formText']}</p>
        <div className="pub-form-grid">
          <label>Student name<input required minLength="2" maxLength="120" value={form.student_name} onChange={event => setForm({ ...form, student_name: event.target.value })} /></label>
          <label>Applying for<select required value={form.applying_class} onChange={event => setForm({ ...form, applying_class: event.target.value })}><option value="">Choose a class</option>{['Nursery','LKG','UKG',...Array.from({ length: 8 }, (_, index) => `Class ${index + 1}`)].map(item => <option key={item}>{item}</option>)}</select></label>
          <label>Parent / guardian name<input required minLength="2" maxLength="120" value={form.parent_name} onChange={event => setForm({ ...form, parent_name: event.target.value })} /></label>
          <label>Phone number<input required type="tel" pattern="[0-9+ -]{10,15}" title="Enter a phone number with 10 to 15 digits." value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label>
          <label className="pub-field-wide">Village / address<input required minLength="3" maxLength="300" value={form.village_address} onChange={event => setForm({ ...form, village_address: event.target.value })} /></label>
          <label>Email (optional)<input type="email" maxLength="254" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></label>
          <label className="pub-field-wide">Message (optional)<textarea rows="3" maxLength="1000" value={form.message} onChange={event => setForm({ ...form, message: event.target.value })} /></label>
        </div>
        {feedback && <div className={`pub-form-feedback ${feedback.type}`} role="status">{feedback.text}</div>}
        <div className="pub-form-actions"><button className="pub-button pub-button-green" disabled={busy}>{busy ? 'Sending…' : 'Send enquiry'} <span>→</span></button>{feedback?.type === 'success' && links.whatsapp && <a className="pub-text-link" href={links.whatsapp} target="_blank" rel="noreferrer">Continue on WhatsApp</a>}</div>
      </form>
    </section>
  </>
}

function NoticesPage({ content, notices }) {
  const [filter, setFilter] = useState('All')
  const filters = ['All','Exams','Holidays','Events','Admissions']
  const filtered = useMemo(() => notices.filter(item => filter === 'All' || String(item.category).toLowerCase() === ({
    Exams: 'exam', Holidays: 'holiday', Events: 'event', Admissions: 'admission',
  }[filter])), [notices, filter])
  return <>
    <PageIntro eyebrow="School updates" title={content['news.heroTitle']} description={content['news.heroDescription']} />
    <section className="pub-section"><div className="pub-filter-row" role="group" aria-label="Filter notices">{filters.map(item => <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div>
      {filtered.length ? <div className="pub-notice-grid">{filtered.map(item => <NoticeCard key={item.id} notice={item} />)}</div> : <div className="pub-empty-state"><span>✦</span><h2>No notices in this category</h2><p>Please check back for future school announcements.</p></div>}
    </section>
  </>
}

function FacultyPage({ content, staff }) {
  const team = staff.length ? staff : staticFaculty
  return <>
    <PageIntro eyebrow="Our people" title={content['faculty.heroTitle']} description={content['faculty.heroDescription']} />
    <section className="pub-section"><div className="pub-section-heading"><div><span className="pub-eyebrow">Dedicated educators</span><h2>{content['faculty.teamTitle']}</h2></div></div><div className="pub-faculty-grid">{team.map((item, index) => <article className="pub-faculty-card" key={item.id}><div className="pub-faculty-avatar">{item.full_name?.trim()?.[0]?.toUpperCase() || 'B'}</div><span className="pub-tag">{item.public_title || (item.role === 'principal' ? 'Principal' : 'Teacher')}</span><h3>{item.full_name}</h3><p>{item.qualification || item.assigned_class || 'Balchand P P Public School'}</p><span className="pub-faculty-number">0{index + 1}</span></article>)}</div></section>
  </>
}

function GalleryArtwork({ index }) {
  return <div className={`pub-gallery-art gallery-art-${index % 4}`} aria-hidden="true"><div className="pub-gallery-sun" /><div className="pub-gallery-building"><i /><i /><i /></div><div className="pub-gallery-ground" /></div>
}

function GalleryPage({ content, gallery }) {
  const [filter, setFilter] = useState('All')
  const [selected, setSelected] = useState(null)
  const categories = ['All', ...galleryCategories]
  const items = gallery.length ? gallery : galleryCategories.map((category, index) => ({ id: `gallery-fallback-${index}`, category, caption: 'School photos will appear here when added by staff.', url: '', alt_text: category }))
  const filtered = filter === 'All' ? items : items.filter(item => item.category === filter)
  return <>
    <PageIntro eyebrow="School life" title={content['gallery.heroTitle']} description={content['gallery.heroDescription']} />
    <section className="pub-section"><div className="pub-filter-row" role="group" aria-label="Filter gallery">{categories.map(item => <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div>
      <div className="pub-gallery-grid">{filtered.map((item, index) => <button className="pub-gallery-card" key={item.id} onClick={() => setSelected(item)} aria-label={`Preview ${item.caption || item.category}`}>
        {item.url ? <img src={item.url} alt={item.alt_text || item.caption || item.category} loading="lazy" /> : <GalleryArtwork index={index} />}
        <span><strong>{item.caption || item.category}</strong><small>{item.category}</small></span>
      </button>)}</div>
    </section>
    {selected && <div className="pub-lightbox" role="dialog" aria-modal="true" aria-label="Gallery image preview" onClick={() => setSelected(null)}><button type="button" className="pub-lightbox-close" onClick={() => setSelected(null)} aria-label="Close preview">×</button><div className="pub-lightbox-content" onClick={event => event.stopPropagation()}>{selected.url ? <img src={selected.url} alt={selected.alt_text || selected.caption || selected.category} /> : <GalleryArtwork index={0} />}<strong>{selected.caption || selected.category}</strong></div></div>}
  </>
}

function ContactPage({ content, links }) {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [feedback, setFeedback] = useState('')
  const mapUrl = `https://www.google.com/maps?q=${encodeURIComponent(content['profile.address'])}&output=embed`
  function sendMessage(event) {
    event.preventDefault()
    if (!links.whatsapp) {
      setFeedback('WhatsApp contact is not configured yet. Please use the school phone number or visit the office.')
      return
    }
    const text = encodeURIComponent(`Hello Balchand P P Public School, my name is ${name}. ${message}`)
    window.open(`${links.whatsapp}?text=${text}`, '_blank', 'noopener,noreferrer')
    setFeedback('Your message is ready to send in WhatsApp.')
  }
  return <>
    <PageIntro eyebrow="Contact" title={content['contact.heroTitle']} description={content['contact.heroDescription']} />
    <section className="pub-section pub-contact-grid"><div className="pub-contact-details"><span className="pub-eyebrow">Visit or call</span><h2>We’d be glad to hear from you</h2><p>{content['profile.address']}</p><div className="pub-contact-fact"><span>School hours</span><strong>{content['profile.timings']}</strong></div>{links.phone && <div className="pub-contact-fact"><span>Phone</span><a href={links.telephone}>{links.phone}</a></div>}{links.email && <div className="pub-contact-fact"><span>Email</span><a href={`mailto:${links.email}`}>{links.email}</a></div>}<div className="pub-actions">{links.whatsapp && <a className="pub-button pub-button-green" href={links.whatsapp} target="_blank" rel="noreferrer">WhatsApp us</a>}{links.phone && <a className="pub-button pub-button-outline-green" href={links.telephone}>Call school</a>}</div></div>
      <form className="pub-form-card pub-contact-form" onSubmit={sendMessage}><span className="pub-eyebrow">Quick message</span><h2>How can we help?</h2><label>Your name<input required maxLength="100" value={name} onChange={event => setName(event.target.value)} /></label><label>Message<textarea required rows="4" maxLength="1000" value={message} onChange={event => setMessage(event.target.value)} /></label>{feedback && <div className="pub-form-feedback" role="status">{feedback}</div>}<button className="pub-button pub-button-green">Continue to WhatsApp <span>→</span></button></form>
    </section>
    <section className="pub-map-section"><div className="pub-section-heading"><div><span className="pub-eyebrow">Find us</span><h2>Visit the school</h2></div><a className="pub-text-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(content['profile.address'])}`} target="_blank" rel="noreferrer">Get directions <span>↗</span></a></div><iframe title="Map to Balchand P P Public School" src={mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></section>
  </>
}

function NotFoundPage() {
  return <section className="pub-empty-state pub-not-found"><span>404</span><h1>Page not found</h1><p>We couldn’t find that school page.</p><a className="pub-button pub-button-green" href="/">Return home</a></section>
}

export default function PublicSite({ path, supabase }) {
  const [settings, setSettings] = useState(null)
  const [notices, setNotices] = useState(fallbackNotices)
  const [staff, setStaff] = useState([])
  const [gallery, setGallery] = useState([])
  const [liveWarning, setLiveWarning] = useState('')

  useEffect(() => {
    if (!supabase) return
    let active = true
    async function load() {
      const [settingsResult, noticesResult, staffResult] = await Promise.all([
        supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('notices').select('id,title,category,content,is_pinned,created_at').eq('is_active', true).order('is_pinned', { ascending: false }).order('created_at', { ascending: false }).limit(30),
        supabase.from('profiles').select('id,full_name,role,assigned_class,public_title,qualification').in('role', ['teacher','principal']).eq('is_active', true).order('full_name'),
      ])
      if (!active) return
      const failed = [settingsResult, noticesResult, staffResult].some(result => result.error)
      if (failed) setLiveWarning('Some live school details are temporarily unavailable. Showing available school information.')
      if (!settingsResult.error && settingsResult.data) {
        setSettings(settingsResult.data)
        const rows = Array.isArray(settingsResult.data.gallery_images) ? settingsResult.data.gallery_images : []
        setGallery(rows.filter(item => item && typeof item === 'object').map((item, index) => ({
          id: `gallery-${index}`,
          category: galleryCategories.includes(item.category) ? item.category : 'Campus',
          caption: item.caption || '',
          alt_text: item.alt_text || item.caption || 'School gallery photo',
          url: safeImageUrl(item.url),
        })).filter(item => item.url))
      }
      if (!noticesResult.error && Array.isArray(noticesResult.data) && noticesResult.data.length) setNotices(noticesResult.data)
      if (!staffResult.error && Array.isArray(staffResult.data) && staffResult.data.length) setStaff(staffResult.data)
    }
    load().catch(() => {
      if (active) setLiveWarning('Some live school details are temporarily unavailable. Showing available school information.')
    })
    return () => { active = false }
  }, [supabase])

  const content = displayContent(settings)
  const legacyHighlights = new Set(['Experienced Teachers', 'Safe Campus', 'Activity Based Learning'])
  const savedHighlights = Array.isArray(settings?.highlights)
    ? settings.highlights.filter(item => item && typeof item === 'object' && typeof item.title === 'string' && typeof item.description === 'string')
    : []
  const hasLegacyHighlights = savedHighlights.some(item => legacyHighlights.has(item.title))
  const highlights = savedHighlights.length && !hasLegacyHighlights ? savedHighlights : fallbackHighlights
  const academics = Array.isArray(settings?.academics)
    ? settings.academics.filter(item => item && typeof item === 'object')
    : []
  const links = schoolLinks(settings || {})
  const route = path === '/news-events' ? '/notices' : path
  let page
  if (route === '/') page = <HomePage content={content} notices={notices} highlights={highlights} links={links} />
  else if (route === '/about') page = <AboutPage content={content} />
  else if (route === '/academics') page = <AcademicsPage content={content} academics={academics} />
  else if (route === '/admissions') page = <AdmissionsPage content={content} settings={settings || {}} supabase={supabase} />
  else if (route === '/notices') page = <NoticesPage content={content} notices={notices} />
  else if (route === '/faculty') page = <FacultyPage content={content} staff={staff} />
  else if (route === '/gallery') page = <GalleryPage content={content} gallery={gallery} />
  else if (route === '/contact') page = <ContactPage content={content} links={links} />
  else page = <NotFoundPage />

  return <div className="public-site">
    <PublicHeader currentPath={route} content={content} />
    {liveWarning && <div className="pub-live-warning" role="status">{liveWarning}</div>}
    <main>{page}</main>
    <PublicFooter content={content} settings={settings || {}} />
  </div>
}
