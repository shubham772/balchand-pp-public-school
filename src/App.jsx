import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { monthRange, supabase, todayISO } from './lib/supabase'
import './App.css'

const PublicSite = lazy(() => import('./PublicSite'))
const PublicCms = lazy(() => import('./PublicCms'))

const staffRoles = ['admin', 'principal']
const attendanceStatuses = ['present', 'absent', 'late', 'leave']
const classLabel = (item) => `${item.name} · ${item.section}`
const displayError = (error) => error?.message || 'Something went wrong. Please try again.'
const currency = (amount) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(amount || 0)
const checked = (result) => {
  if (result.error) throw result.error
  return result.data
}
const academicYearFor = (month) => {
  const [year, monthNumber] = month.split('-').map(Number)
  const start = monthNumber >= 4 ? year : year - 1
  return `${start}-${String(start + 1).slice(-2)}`
}
const academicYearStart = (month) => `${Number(month.slice(0, 4)) - (Number(month.slice(5, 7)) < 4 ? 1 : 0)}-04-01`

function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  const isDashboard = path === '/dashboard' || path.startsWith('/dashboard/')
  const isLogin = path === '/login'
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    if (!supabase || (!isDashboard && !isLogin)) return undefined
    let active = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setAuthError(displayError(error))
      if (active) {
        setSession(data?.session ?? null)
        if (!data?.session) setLoading(false)
      }
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setProfile(null)
      setLoading(Boolean(nextSession))
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [isDashboard, isLogin])

  useEffect(() => {
    if ((!isDashboard && !isLogin) || !supabase || !session?.user?.id) return
    let active = true
    supabase.from('profiles').select('id, full_name, role, is_active')
      .eq('id', session.user.id).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        if (error) setAuthError(displayError(error))
        else if (!data || !data.is_active) {
          setAuthError('This account is inactive or has no staff profile.')
          supabase.auth.signOut()
        } else {
          setProfile(data)
          setAuthError('')
        }
        setLoading(false)
      })
    return () => { active = false }
  }, [isDashboard, isLogin, session])

  useEffect(() => {
      if (isLogin && session && profile) window.location.replace('/dashboard')
  }, [isLogin, session, profile])

  if (!isDashboard && !isLogin) return <Suspense fallback={<main className="loading-screen">Loading school website…</main>}><PublicSite path={path} supabase={supabase} /></Suspense>

  if (isLogin) {
      if (supabase && loading) return <main className="loading-screen">Checking staff session…</main>
      if (session && profile) return <main className="loading-screen">Opening school workspace…</main>
      return <Login error={!supabase ? 'Staff sign-in is unavailable until Supabase is configured.' : authError} onLogin={async (email, password) => {
        if (!supabase) return
        setAuthError('')
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) setAuthError(displayError(error))
      }} />
  }

  if (!supabase) return <SetupNotice />
  if (loading) return <main className="loading-screen">Loading school workspace…</main>
  if (!session || !profile) {
    return <Login error={authError} onLogin={async (email, password) => {
      setAuthError('')
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setAuthError(displayError(error))
    }} />
  }

  const invoiceMatch = path.match(/^\/dashboard\/fees\/invoice\/([^/]+)$/)
  const page = invoiceMatch ? 'fee-invoice'
      : path === '/dashboard/cms' ? 'cms'
        : path === '/dashboard/fees/schedule' ? 'fee-schedule'
      : path === '/dashboard/fees/payments' ? 'fee-payments'
        : path.endsWith('/staff') ? 'staff'
    : path.endsWith('/students') && path.includes('/attendance/') ? 'student-attendance'
      : path.endsWith('/teachers') && path.includes('/attendance/') ? 'teacher-attendance'
        : path.endsWith('/students') ? 'students' : 'home'
  const canManage = staffRoles.includes(profile.role)
  const isFeePage = page.startsWith('fee-')
  const allowed = page !== 'staff' && !isFeePage && page !== 'cms' || canManage

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/dashboard">
          <span className="brand-mark">B</span>
          <span><strong>Balchand P P</strong><small>School ERP</small></span>
        </a>
        <div className="nav-label">WORKSPACE</div>
        <nav className="side-nav">
          <NavLink href="/dashboard" active={page === 'home'}>Overview</NavLink>
          {canManage && <NavLink href="/dashboard/cms" active={page === 'cms'}>Public website CMS</NavLink>}
          {canManage && <NavLink href="/dashboard/staff" active={page === 'staff'}>Staff & teachers</NavLink>}
          <NavLink href="/dashboard/students" active={page === 'students'}>Student directory</NavLink>
          {canManage && <>
            <div className="nav-label nav-spacer">FINANCE</div>
            <NavLink href="/dashboard/fees/schedule" active={page === 'fee-schedule'}>Fee schedule</NavLink>
            <NavLink href="/dashboard/fees/payments" active={page === 'fee-payments' || page === 'fee-invoice'}>Fee collection</NavLink>
          </>}
          <div className="nav-label nav-spacer">ATTENDANCE</div>
          <NavLink href="/dashboard/attendance/students" active={page === 'student-attendance'}>Student roll call</NavLink>
          <NavLink href="/dashboard/attendance/teachers" active={page === 'teacher-attendance'}>Teacher attendance</NavLink>
          <NavLink href="/" active={false}>View school website</NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="user-chip"><span className="avatar">{(profile.full_name || 'S')[0].toUpperCase()}</span>
            <span className="user-meta"><strong>{profile.full_name || 'Staff member'}</strong><small>{profile.role}</small></span>
          </div>
          <button className="signout-button" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </aside>
      <main className="main-content">
        {!allowed ? <Notice tone="error">Only admin and principal accounts can access finance, staff management, and the website CMS.</Notice>
          : page === 'cms' ? <Suspense fallback={<div className="loading-line">Loading website CMS…</div>}><PublicCms supabase={supabase} /></Suspense>
            : page === 'staff' ? <StaffManager profile={profile} />
            : page === 'students' ? <StudentDirectory profile={profile} />
              : page === 'student-attendance' ? <StudentAttendance profile={profile} />
                : page === 'teacher-attendance' ? <TeacherAttendance profile={profile} />
                  : page === 'fee-schedule' ? <FeeSchedule />
                    : page === 'fee-payments' ? <FeePayments />
                      : page === 'fee-invoice' ? <FeeInvoice invoiceId={decodeURIComponent(invoiceMatch[1])} />
                        : <Overview profile={profile} canManage={canManage} />}
      </main>
    </div>
  )
}

function SetupNotice() {
  return <main className="center-card">
    <span className="eyebrow">School ERP setup</span>
    <h1>Connect your Supabase project</h1>
    <p>Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> (or <code>VITE_SUPABASE_ANON_KEY</code>) to a local <code>.env</code> file, then restart the dev server.</p>
  </main>
}

function Login({ onLogin, error }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    try { await onLogin(email, password) } finally { setBusy(false) }
  }
  return <main className="login-layout">
    <section className="login-card">
      <span className="brand-mark large">B</span>
      <span className="eyebrow">BALCHAND P P PUBLIC SCHOOL</span>
      <h1>Welcome back</h1>
      <p className="muted">Sign in to manage your school workspace.</p>
      <form className="form-stack" onSubmit={submit}>
        <Field label="Email"><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <Notice tone="error">{error}</Notice>}
        <button className="button primary wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <a className="button secondary wide" href="/">← Go to school website</a>
    </section>
  </main>
}

function NavLink({ href, active, children }) {
  return <a className={`nav-link${active ? ' active' : ''}`} href={href}><span className="nav-dot" />{children}</a>
}

function Overview({ profile, canManage }) {
  const { data, error, reload } = usePageData(async () => {
    const today = todayISO()
    if (!canManage) {
      const classes = checked(await supabase.from('classes').select('id, name, section').eq('class_teacher_id', profile.id)) || []
      const classIds = classes.map((item) => item.id)
      const [students, present] = await Promise.all([
        classIds.length ? supabase.from('students').select('id', { count: 'exact', head: true }).eq('status', 'active').in('class_id', classIds) : Promise.resolve({ count: 0, error: null }),
        classIds.length ? supabase.from('student_attendance').select('id', { count: 'exact', head: true }).eq('date', today).in('class_id', classIds).in('status', ['present', 'late']) : Promise.resolve({ count: 0, error: null }),
      ])
      checked(students); checked(present)
      return {
        teacher: true, activeStudents: students.count || 0, present: present.count || 0,
        attendance: students.count ? Math.round((present.count || 0) * 100 / students.count) : 0,
        className: classes.map(classLabel).join(', ') || 'No assigned class',
      }
    }

    const monthRangeForNow = monthRange(today.slice(0, 7))
    const [active, present, staff, payments, dues, enquiries] = await Promise.all([
      supabase.from('students').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      supabase.from('student_attendance').select('id', { count: 'exact', head: true }).eq('date', today).in('status', ['present', 'late']),
      supabase.from('teacher_attendance').select('id', { count: 'exact', head: true }).eq('date', today).in('status', ['present', 'half_day']),
      supabase.from('fee_payments').select('amount_paid').gte('payment_date', monthRangeForNow.from).lte('payment_date', today),
      supabase.from('fee_invoices').select('due_amount').gt('due_amount', 0),
      supabase.from('admission_enquiries').select('id, student_name, applying_class, parent_name, status, created_at').order('created_at', { ascending: false }).limit(5),
    ])
    for (const result of [active, present, staff, payments, dues, enquiries]) checked(result)
    return {
      activeStudents: active.count || 0, presentStudents: present.count || 0, attendance: active.count ? Math.round((present.count || 0) * 100 / active.count) : 0,
      staffPresent: staff.count || 0, collected: (payments.data || []).reduce((total, item) => total + Number(item.amount_paid), 0),
      pending: (dues.data || []).reduce((total, item) => total + Number(item.due_amount), 0), enquiries: enquiries.data || [],
    }
  }, [canManage, profile.id])
  return <>
    <PageHeading eyebrow="SCHOOL WORKSPACE" title={`Good day, ${profile.full_name || 'there'}`} description="Live school operations for today." actions={<button className="button secondary" onClick={reload}>↻ Refresh</button>} />
    {error && <Notice tone="error">{error}</Notice>}
    {!canManage ? <>
      <div className="kpi-grid">
        <KpiCard label="Active students in my class" value={data?.activeStudents ?? '—'} note={data?.className} />
        <KpiCard label="Student attendance today" value={data ? `${data.attendance}%` : '—'} note={data ? `${data.present} present / late` : 'Loading today’s roll call'} />
      </div>
    </> : <div className="kpi-grid">
      <KpiCard label="Active students" value={data?.activeStudents ?? '—'} icon="ST" />
      <KpiCard label="Student attendance today" value={data ? `${data.attendance}%` : '—'} note={data ? `${data.presentStudents} present / late` : 'Loading today’s roll call'} icon="AT" />
      <KpiCard label="Staff present today" value={data?.staffPresent ?? '—'} note="Present or half-day" icon="SF" />
      <KpiCard label="Monthly fee ledger" value={data ? currency(data.collected) : '—'} note={data ? `Pending dues: ${currency(data.pending)}` : 'Loading fee ledger'} icon="₹" />
    </div>}
    {canManage && <section className="panel table-panel recent-enquiries">
      <PanelHeading title="Recent admission enquiries" subtitle="Latest enquiries received by the school." />
      {!data ? <LoadingLine /> : data.enquiries.length ? <div className="table-scroll"><table><thead><tr><th>Student</th><th>Applying for</th><th>Parent</th><th>Received</th><th>Status</th></tr></thead>
        <tbody>{data.enquiries.map((item) => <tr key={item.id}><td><strong>{item.student_name}</strong></td><td>{item.applying_class}</td><td>{item.parent_name}</td><td>{new Date(item.created_at).toLocaleDateString('en-IN')}</td><td><span className="badge">{item.status}</span></td></tr>)}</tbody></table></div>
        : <EmptyState title="No admission enquiries yet" detail="New website enquiries will appear here." />}
    </section>}
    <div className="overview-grid">
      {canManage && <QuickLink href="/dashboard/staff" icon="01" title="Staff & teachers" detail="Provision staff profiles and assign class teachers" />}
      <QuickLink href="/dashboard/students" icon="02" title="Student directory" detail="Find, maintain, import or export student records" />
      <QuickLink href="/dashboard/attendance/students" icon="03" title="Student roll call" detail="Take class attendance and review monthly summaries" />
      <QuickLink href="/dashboard/attendance/teachers" icon="04" title="Teacher attendance" detail="Record check-ins and review staff attendance" />
      {canManage && <QuickLink href="/dashboard/fees/schedule" icon="05" title="Fee schedule" detail="Set class fees and generate monthly invoices" />}
      {canManage && <QuickLink href="/dashboard/fees/payments" icon="06" title="Fee collection" detail="Collect payments and print receipts" />}
    </div>
  </>
}

function KpiCard({ label, value, note, icon }) {
  return <article className="kpi-card"><div className="kpi-head"><span>{label}</span>{icon && <b>{icon}</b>}</div><strong>{value}</strong>{note && <small>{note}</small>}</article>
}

function QuickLink({ href, icon, title, detail }) {
  return <a className="quick-link" href={href}><span className="quick-icon">{icon}</span><span><strong>{title}</strong><small>{detail}</small></span><b>↗</b></a>
}

function PageHeading({ eyebrow, title, description, actions }) {
  return <header className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="heading-actions">{actions}</div>}</header>
}

function Notice({ tone = 'info', children }) {
  return <div className={`notice ${tone}`} role="status">{children}</div>
}

function Field({ label, children, className = '' }) {
  return <label className={`field ${className}`}><span>{label}</span>{children}</label>
}

function usePageData(loader, dependencies = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let active = true

    loader().then((next) => {
      if (active) {
        setData(next)
        setError('')
      }
    })
      .catch((cause) => { if (active) setError(displayError(cause)) })
    return () => { active = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, refresh])
  return { data, error, reload: () => setRefresh((value) => value + 1), setData }
}

function StaffManager({ profile }) {
  const [form, setForm] = useState({ id: '', full_name: '', role: 'teacher', phone: '' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const { data, error, reload } = usePageData(async () => {
    const [people, classes] = await Promise.all([
      supabase.from('profiles').select('id, full_name, role, phone, is_active').order('full_name'),
      supabase.from('classes').select('id, name, section, class_teacher_id').order('name'),
    ])
    return { people: checked(people) || [], classes: checked(classes) || [] }
  })
  async function provision(event) {
    event.preventDefault()
    setBusy(true); setMessage('')
    try {
      checked(await supabase.from('profiles').upsert({
        id: form.id.trim(), full_name: form.full_name.trim(), role: form.role,
        phone: form.phone.trim() || null, is_active: true,
      }))
      setForm({ id: '', full_name: '', role: 'teacher', phone: '' })
      setMessage('Profile saved. The user must already exist in Supabase Authentication.')
      reload()
    } catch (cause) { setMessage(displayError(cause)) } finally { setBusy(false) }
  }
  async function assign(classId, teacherId) {
    try {
      checked(await supabase.from('classes').update({ class_teacher_id: teacherId || null }).eq('id', classId))
      reload()
    } catch (cause) { setMessage(displayError(cause)) }
  }
  async function toggleActive(person) {
    try {
      checked(await supabase.from('profiles').update({ is_active: !person.is_active }).eq('id', person.id))
      reload()
    } catch (cause) { setMessage(displayError(cause)) }
  }
  const eligible = data?.people.filter((item) => ['teacher', 'principal'].includes(item.role)) || []
  return <>
    <PageHeading eyebrow="PEOPLE & ACCESS" title="Staff & teachers" description="Manage staff profiles, active access and class assignments." />
    {profile.role === 'principal' && <Notice>Principals can provision teacher or principal profiles. Only an admin can promote accounts to admin.</Notice>}
    {message && <Notice tone={message.startsWith('Profile saved') ? 'success' : 'error'}>{message}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    <div className="content-grid staff-grid">
      <section className="panel">
        <PanelHeading title="Provision a profile" subtitle="Enter the UUID of an existing Supabase Auth user." />
        <form className="form-grid" onSubmit={provision}>
          <Field label="Auth user ID" className="span-2"><input required value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} placeholder="UUID from Authentication → Users" /></Field>
          <Field label="Full name"><input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
          <Field label="Role"><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="teacher">Teacher</option><option value="principal">Principal</option>
            {profile.role === 'admin' && <option value="admin">Admin</option>}
          </select></Field>
          <Field label="Phone"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <div className="form-actions"><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></div>
        </form>
        <p className="helper-text">Create the Auth user in Supabase first. Never expose a service-role key in the browser.</p>
      </section>
      <section className="panel">
        <PanelHeading title="Assign class teachers" subtitle="Each class can have one assigned teacher." />
        {!data ? <LoadingLine /> : data.classes.map((room) => <div className="assignment-row" key={room.id}>
          <span><strong>{room.name}</strong><small>Section {room.section}</small></span>
          <select aria-label={`Teacher for ${classLabel(room)}`} value={room.class_teacher_id || ''} onChange={(e) => assign(room.id, e.target.value)}>
            <option value="">Unassigned</option>{eligible.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </select>
        </div>)}
      </section>
    </div>
    <section className="panel table-panel">
      <PanelHeading title="Staff directory" subtitle={`${data?.people.length ?? 0} profiles`} />
      {!data ? <LoadingLine /> : <div className="table-scroll"><table><thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Access</th><th /></tr></thead>
        <tbody>{data.people.map((person) => <tr key={person.id}><td><strong>{person.full_name || 'Unnamed account'}</strong><small className="table-sub">{person.id}</small></td>
          <td><span className="badge">{person.role}</span></td><td>{person.phone || '—'}</td>
          <td><span className={`status-pill ${person.is_active ? 'good' : 'muted-pill'}`}>{person.is_active ? 'Active' : 'Inactive'}</span></td>
          <td><button className="text-button" disabled={person.id === profile.id} onClick={() => toggleActive(person)}>{person.is_active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div>}
    </section>
  </>
}

function StudentDirectory({ profile }) {
  const canEdit = staffRoles.includes(profile.role)
  const emptyForm = { full_name: '', father_name: '', mother_name: '', dob: '', gender: '', class_id: '', roll_no: '', parent_phone: '', village_address: '', status: 'active', admission_date: todayISO() }
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState('')
  const [query, setQuery] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [villageFilter, setVillageFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const { data, error, reload } = usePageData(async () => {
    const [students, classes] = await Promise.all([
      supabase.from('students').select('*, classes(name, section)').order('full_name'),
      supabase.from('classes').select('id, name, section').order('name'),
    ])
    return { students: checked(students) || [], classes: checked(classes) || [] }
  })
  const filtered = useMemo(() => (data?.students || []).filter((student) => {
    const text = `${student.full_name} ${student.admission_no} ${student.father_name} ${student.parent_phone}`.toLowerCase()
    return (!query || text.includes(query.toLowerCase()))
      && (!classFilter || student.class_id === classFilter)
      && (!villageFilter || student.village_address.toLowerCase().includes(villageFilter.toLowerCase()))
  }), [data, query, classFilter, villageFilter])
  async function saveStudent(event) {
    event.preventDefault(); setBusy(true); setMessage('')
    const payload = {
      ...form, roll_no: form.roll_no ? Number(form.roll_no) : null,
      dob: form.dob || null, gender: form.gender || null, class_id: form.class_id || null,
    }
    try {
      if (editing) checked(await supabase.from('students').update(payload).eq('id', editing))
      else checked(await supabase.from('students').insert(payload))
      setForm(emptyForm); setEditing('')
      setMessage(editing ? 'Student record updated.' : 'Student added. Admission number was generated automatically.')
      reload()
    } catch (cause) { setMessage(displayError(cause)) } finally { setBusy(false) }
  }
  function editStudent(student) {
    setEditing(student.id)
    setForm({ ...emptyForm, ...student, dob: student.dob || '', admission_date: student.admission_date || todayISO(), roll_no: student.roll_no || '' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function exportCsv() {
    const columns = ['admission_no', 'full_name', 'father_name', 'mother_name', 'dob', 'gender', 'class_id', 'roll_no', 'parent_phone', 'village_address', 'status', 'admission_date']
    const csv = [columns.join(','), ...filtered.map((row) => columns.map((key) => csvCell(row[key])).join(','))].join('\r\n')
    downloadFile('students.csv', csv, 'text/csv;charset=utf-8')
  }
  async function importCsv(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setMessage('')
    try {
      const rows = parseCsv(await file.text())
      const classMap = new Map((data?.classes || []).flatMap((room) => [[classLabel(room).toLowerCase(), room.id], [room.name.toLowerCase(), room.id]]))
      const records = rows.map((row) => {
        const get = (...keys) => keys.map((key) => row[key]).find(Boolean) || ''
        const classValue = get('class_id', 'class')
        return {
          full_name: get('full_name', 'name').trim(),
          father_name: get('father_name').trim(), mother_name: get('mother_name').trim(),
          dob: get('dob') || null, gender: get('gender') || null,
          class_id: classMap.get(classValue.toLowerCase()) || (classValue || null),
          roll_no: get('roll_no') ? Number(get('roll_no')) : null,
          parent_phone: get('parent_phone', 'phone').trim(),
          village_address: get('village_address', 'village').trim(),
          status: get('status') || 'active',
          admission_date: get('admission_date') || todayISO(),
        }
      }).filter((row) => row.full_name)
      if (!records.length) throw new Error('No students found. Include a full_name column and at least one data row.')
      checked(await supabase.from('students').insert(records))
      setMessage(`${records.length} student record${records.length === 1 ? '' : 's'} imported.`)
      reload()
    } catch (cause) { setMessage(displayError(cause)) } finally { event.target.value = '' }
  }
  return <>
    <PageHeading eyebrow="STUDENT RECORDS" title="Student directory" description={canEdit ? 'Search, maintain and export current student records.' : 'Search and export student records for your school.'} actions={<button className="button secondary" onClick={exportCsv}>↓ Export CSV</button>} />
    {message && <Notice tone={/added|updated|imported/.test(message) ? 'success' : 'error'}>{message}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    {canEdit && <section className="panel student-form-panel">
      <PanelHeading title={editing ? 'Edit student' : 'Add a student'} subtitle={editing ? 'Update student details below.' : 'Admission number is assigned automatically when saved.'} />
      <form className="form-grid student-form" onSubmit={saveStudent}>
        <Field label="Student name"><input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
        <Field label="Class"><select value={form.class_id || ''} onChange={(e) => setForm({ ...form, class_id: e.target.value })}><option value="">Select class</option>{data?.classes.map((room) => <option key={room.id} value={room.id}>{classLabel(room)}</option>)}</select></Field>
        <Field label="Father's name"><input value={form.father_name} onChange={(e) => setForm({ ...form, father_name: e.target.value })} /></Field>
        <Field label="Mother's name"><input value={form.mother_name} onChange={(e) => setForm({ ...form, mother_name: e.target.value })} /></Field>
        <Field label="Date of birth"><input type="date" value={form.dob || ''} onChange={(e) => setForm({ ...form, dob: e.target.value })} /></Field>
        <Field label="Gender"><select value={form.gender || ''} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option value="">Not specified</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></Field>
        <Field label="Roll no."><input type="number" min="1" value={form.roll_no} onChange={(e) => setForm({ ...form, roll_no: e.target.value })} /></Field>
        <Field label="Parent phone"><input type="tel" value={form.parent_phone} onChange={(e) => setForm({ ...form, parent_phone: e.target.value })} /></Field>
        <Field label="Village / address" className="span-2"><input value={form.village_address} onChange={(e) => setForm({ ...form, village_address: e.target.value })} /></Field>
        {editing && <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option></select></Field>}
        <div className="form-actions span-2"><button className="button primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add student'}</button>{editing && <button className="button secondary" type="button" onClick={() => { setEditing(''); setForm(emptyForm) }}>Cancel</button>}</div>
      </form>
    </section>}
    <section className="panel table-panel">
      <div className="toolbar">
        <PanelHeading title="Students" subtitle={`${filtered.length} shown`} />
        <div className="toolbar-actions">
          {canEdit && <label className="button secondary file-button">↑ Import CSV<input type="file" accept=".csv,text/csv" onChange={importCsv} /></label>}
          <input className="search-input" placeholder="Search name, admission no…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select aria-label="Filter by class" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}><option value="">All classes</option>{data?.classes.map((room) => <option key={room.id} value={room.id}>{classLabel(room)}</option>)}</select>
          <input aria-label="Filter by village" placeholder="Filter village" value={villageFilter} onChange={(e) => setVillageFilter(e.target.value)} />
        </div>
      </div>
      {!data ? <LoadingLine /> : filtered.length ? <div className="table-scroll"><table><thead><tr><th>Admission no.</th><th>Student</th><th>Class</th><th>Parent phone</th><th>Village</th><th>Status</th>{canEdit && <th />}</tr></thead>
        <tbody>{filtered.map((student) => <tr key={student.id}><td className="mono">{student.admission_no}</td><td><strong>{student.full_name}</strong><small className="table-sub">{student.father_name ? `S/o ${student.father_name}` : '—'}</small></td>
          <td>{student.classes ? classLabel(student.classes) : '—'}</td><td>{student.parent_phone || '—'}</td><td>{student.village_address || '—'}</td>
          <td><span className={`status-pill ${student.status === 'active' ? 'good' : 'muted-pill'}`}>{student.status}</span></td>{canEdit && <td><button className="text-button" onClick={() => editStudent(student)}>Edit</button></td>}</tr>)}</tbody></table></div>
        : <EmptyState title="No students found" detail="Try changing your filters or add a new student." />}
    </section>
  </>
}

function StudentAttendance({ profile }) {
  const [classId, setClassId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [statusOverrides, setStatusOverrides] = useState({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const { data, error, reload } = usePageData(async () => {
    const classes = checked(await supabase.from('classes').select('id, name, section, class_teacher_id').order('name')) || []
    const selected = classId || (profile.role === 'teacher' ? classes.find((room) => room.class_teacher_id === profile.id)?.id : classes[0]?.id) || ''
    const range = monthRange(month)
    const [studentsResult, dayResult, monthResult] = await Promise.all([
      supabase.from('students').select('id, admission_no, full_name, roll_no').eq('class_id', selected).eq('status', 'active').order('roll_no', { ascending: true }),
      supabase.from('student_attendance').select('student_id, status').eq('class_id', selected).eq('date', date),
      supabase.from('student_attendance').select('student_id, status').eq('class_id', selected).gte('date', range.from).lte('date', range.to),
    ])
    return { classes, selected, students: checked(studentsResult) || [], day: checked(dayResult) || [], month: checked(monthResult) || [] }
  }, [classId, date, month, profile.id, profile.role])
  const statuses = { ...Object.fromEntries((data?.day || []).map((item) => [item.student_id, item.status])), ...statusOverrides }
  const restricted = profile.role === 'teacher' && data && !data.classes.some((room) => room.id === data.selected && room.class_teacher_id === profile.id)
  const summary = useMemo(() => {
    const map = new Map()
    for (const row of data?.month || []) {
      const item = map.get(row.student_id) || { attended: 0, recorded: 0 }
      item.recorded++
      if (row.status === 'present' || row.status === 'late') item.attended++
      map.set(row.student_id, item)
    }
    return map
  }, [data])
  async function saveRows(ids, status) {
    if (!data?.selected || !ids.length) return
    setBusy(true); setMessage('')
    setStatusOverrides((current) => ({ ...current, ...Object.fromEntries(ids.map((id) => [id, status])) }))
    const rows = ids.map((student_id) => ({ student_id, class_id: data.selected, date, status, marked_by: profile.id }))
    try {
      checked(await supabase.from('student_attendance').upsert(rows, { onConflict: 'student_id,date' }))
      setMessage(`${ids.length === 1 ? 'Attendance saved.' : `Attendance saved for ${ids.length} students.`}`)
      reload()
    } catch (cause) { setMessage(displayError(cause)); reload() } finally { setBusy(false) }
  }
  return <>
    <PageHeading eyebrow="DAILY ROLL CALL" title="Student attendance" description="Take a class roll call and review this month's recorded attendance." />
    {message && <Notice tone={message.includes('saved') ? 'success' : 'error'}>{message}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    <section className="panel attendance-controls">
      <Field label="Class"><select value={data?.selected || classId} onChange={(e) => { setClassId(e.target.value); setStatusOverrides({}) }}>{data?.classes.filter((room) => staffRoles.includes(profile.role) || room.class_teacher_id === profile.id).map((room) => <option key={room.id} value={room.id}>{classLabel(room)}</option>)}</select></Field>
      <Field label="Attendance date"><input type="date" value={date} onChange={(e) => { setDate(e.target.value); setStatusOverrides({}) }} /></Field>
      <Field label="Summary month"><input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
      {(staffRoles.includes(profile.role) || profile.role === 'teacher') && <button className="button primary" disabled={busy || restricted || !data?.students.length} onClick={() => saveRows(data.students.map((item) => item.id), 'present')}>✓ Mark all present</button>}
      {profile.role === 'teacher' && <span className="helper-text inline-helper">You can take attendance for your assigned class.</span>}
    </section>
    {restricted && <Notice tone="error">This class is not assigned to your teacher profile.</Notice>}
    <section className="panel table-panel">
      <PanelHeading title={data?.classes.find((room) => room.id === data.selected) ? classLabel(data.classes.find((room) => room.id === data.selected)) : 'Class roll'} subtitle={`${data?.students.length ?? 0} active students`} />
      {!data ? <LoadingLine /> : !data.students.length ? <EmptyState title="No students in this class" detail="Add students to this class to start taking attendance." /> : <div className="table-scroll"><table className="roll-table"><thead><tr><th>Roll</th><th>Admission no.</th><th>Student name</th><th>Today</th><th>{month} attendance</th></tr></thead>
        <tbody>{data.students.map((student, index) => {
          const record = summary.get(student.id)
          const percent = record?.recorded ? Math.round(record.attended / record.recorded * 100) : null
          return <tr key={student.id}><td>{student.roll_no || index + 1}</td><td className="mono">{student.admission_no}</td><td><strong>{student.full_name}</strong></td>
            <td><div className="status-toggles">{attendanceStatuses.map((status) => <button key={status} disabled={busy || restricted} title={status} aria-label={`${student.full_name}: ${status}`} className={statuses[student.id] === status ? `selected ${status}` : ''} onClick={() => saveRows([student.id], status)}>{status[0].toUpperCase()}</button>)}</div></td>
            <td>{percent === null ? <span className="muted">No records</span> : <span className="percent-cell"><span className="progress"><i style={{ width: `${percent}%` }} /></span><strong>{percent}%</strong></span>}</td></tr>
        })}</tbody></table></div>}
    </section>
  </>
}

function TeacherAttendance({ profile }) {
  const [date, setDate] = useState(todayISO())
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const canManage = staffRoles.includes(profile.role)
  const { data, error, reload } = usePageData(async () => {
    const range = monthRange(month)
    const request = canManage
      ? Promise.all([
        supabase.from('profiles').select('id, full_name, role').in('role', ['teacher', 'principal']).order('full_name'),
        supabase.from('teacher_attendance').select('teacher_id, date, check_in_time, status, remarks').gte('date', range.from).lte('date', range.to).order('date', { ascending: false }),
      ])
      : Promise.all([
        supabase.from('profiles').select('id, full_name, role').eq('id', profile.id),
        supabase.from('teacher_attendance').select('teacher_id, date, check_in_time, status, remarks').eq('teacher_id', profile.id).gte('date', range.from).lte('date', range.to).order('date', { ascending: false }),
      ])
    const [peopleResult, attendanceResult] = await request
    return { people: checked(peopleResult) || [], attendance: checked(attendanceResult) || [] }
  }, [month, canManage, profile.id])
  const todayRow = data?.attendance.find((row) => row.teacher_id === profile.id && row.date === date)
  async function updateAttendance(teacherId, status) {
    setBusy(true); setMessage('')
    const row = { teacher_id: teacherId, date, status, remarks: '' }
    if (status === 'present') row.check_in_time = new Date().toISOString()
    try {
      checked(await supabase.from('teacher_attendance').upsert(row, { onConflict: 'teacher_id,date' }))
      setMessage('Teacher attendance saved.')
      reload()
    } catch (cause) { setMessage(displayError(cause)) } finally { setBusy(false) }
  }
  const count = (id) => data?.attendance.filter((row) => row.teacher_id === id && row.status !== 'absent' && row.status !== 'leave').length || 0
  return <>
    <PageHeading eyebrow="STAFF ATTENDANCE" title="Teacher attendance" description={canManage ? 'Review and override staff attendance for the selected month.' : 'Record your check-in for the selected date.'} />
    {message && <Notice tone={message.includes('saved') ? 'success' : 'error'}>{message}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    <section className="panel attendance-controls teacher-controls">
      <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Summary month"><input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
      {!canManage && <div className="checkin-action">{todayRow ? <span className="status-pill good">Checked in · {todayRow.status}</span> : <button className="button primary" disabled={busy} onClick={() => updateAttendance(profile.id, 'present')}>✓ Check in now</button>}</div>}
    </section>
    {canManage && <div className="metric-row"><Metric label="Staff listed" value={data?.people.length ?? '—'} /><Metric label="Records this month" value={data?.attendance.length ?? '—'} /><Metric label="Present / half-day" value={data?.attendance.filter((row) => ['present', 'half_day'].includes(row.status)).length ?? '—'} /></div>}
    <section className="panel table-panel">
      <PanelHeading title={canManage ? 'Staff attendance log' : 'My monthly attendance'} subtitle={`${month} · ${data?.attendance.length ?? 0} records`} />
      {!data ? <LoadingLine /> : !data.people.length ? <EmptyState title="No staff profiles found" detail="Create staff profiles in Staff & teachers first." /> : <div className="table-scroll"><table><thead><tr><th>Staff member</th><th>Date</th><th>Check-in</th><th>Status</th>{canManage && <th>Monthly total</th>}</tr></thead>
        <tbody>{(canManage ? data.attendance.map((row) => ({ ...row, person: data.people.find((person) => person.id === row.teacher_id) })) : data.attendance.map((row) => ({ ...row, person: data.people[0] }))).map((row) => <tr key={`${row.teacher_id}-${row.date}`}>
          <td><strong>{row.person?.full_name || 'Staff member'}</strong><small className="table-sub">{row.person?.role}</small></td><td>{row.date}</td>
          <td>{row.check_in_time ? new Date(row.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
          <td>{canManage ? <select aria-label={`Attendance status for ${row.person?.full_name} on ${row.date}`} value={row.status} onChange={(e) => { setDate(row.date); updateAttendance(row.teacher_id, e.target.value) }}><option value="present">Present</option><option value="absent">Absent</option><option value="half_day">Half day</option><option value="leave">Leave</option></select> : <span className={`status-pill ${row.status === 'present' ? 'good' : 'muted-pill'}`}>{row.status.replace('_', ' ')}</span>}</td>
          {canManage && <td>{count(row.teacher_id)} present / half-day</td>}</tr>)}</tbody></table>
        {canManage && data.attendance.length === 0 && <EmptyState title="No attendance records" detail="Teacher check-ins will appear here." />}
      </div>}
    </section>
    {canManage && <section className="panel staff-mark-panel"><PanelHeading title="Mark staff status" subtitle={`Set attendance for ${date}.`} />
      {!data ? <LoadingLine /> : <div className="staff-mark-grid">{data.people.map((person) => {
        const saved = data.attendance.find((row) => row.teacher_id === person.id && row.date === date)
        return <div className="staff-mark-row" key={person.id}><span><strong>{person.full_name}</strong><small>{person.role} · {saved?.status || 'Not marked'}</small></span>
          <select aria-label={`Set attendance for ${person.full_name}`} value={saved?.status || ''} onChange={(e) => e.target.value && updateAttendance(person.id, e.target.value)}><option value="">Mark status…</option><option value="present">Present</option><option value="absent">Absent</option><option value="half_day">Half day</option><option value="leave">Leave</option></select></div>
      })}</div>}
    </section>}
  </>
}

function FeeSchedule() {
  const defaultMonth = todayISO().slice(0, 7)
  const [form, setForm] = useState({ class_id: '', fee_head: '', amount: '', frequency: 'monthly', academic_year: academicYearFor(defaultMonth) })
  const [editId, setEditId] = useState('')
  const [billingMonth, setBillingMonth] = useState(defaultMonth)
  const [dueDate, setDueDate] = useState(`${defaultMonth}-10`)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const { data, error, reload } = usePageData(async () => {
    const [classes, schedules] = await Promise.all([
      supabase.from('classes').select('id, name, section').order('name'),
      supabase.from('fee_structures').select('*, classes(name, section)').order('academic_year', { ascending: false }),
    ])
    return { classes: checked(classes) || [], schedules: checked(schedules) || [] }
  })
  const selectedClass = form.class_id || data?.classes[0]?.id || ''

  function startEdit(item) {
    setEditId(item.id)
    setForm({ class_id: item.class_id, fee_head: item.fee_head, amount: String(item.amount), frequency: item.frequency, academic_year: item.academic_year })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  async function saveSchedule(event) {
    event.preventDefault()
    setBusy(true); setMessage('')
    const row = { ...form, class_id: selectedClass, fee_head: form.fee_head.trim(), amount: Number(form.amount) }
    try {
      checked(editId
        ? await supabase.from('fee_structures').update(row).eq('id', editId)
        : await supabase.from('fee_structures').insert(row))
      setMessage(editId ? 'Fee schedule updated.' : 'Fee schedule added.')
      setEditId('')
      setForm((current) => ({ ...current, fee_head: '', amount: '' }))
      reload()
    } catch (cause) { setMessage(displayError(cause)) } finally { setBusy(false) }
  }
  async function removeSchedule(item) {
    if (!window.confirm(`Delete ${item.fee_head} for ${classLabel(item.classes)}?`)) return
    try {
      checked(await supabase.from('fee_structures').delete().eq('id', item.id))
      setMessage('Fee schedule deleted.')
      reload()
    } catch (cause) { setMessage(displayError(cause)) }
  }
  async function generateInvoices() {
    if (!selectedClass) return
    setBusy(true); setMessage('')
    const monthDate = `${billingMonth}-01`
    const year = academicYearFor(billingMonth)
    try {
      const schedules = checked(await supabase.from('fee_structures').select('id, fee_head, amount, frequency').eq('class_id', selectedClass).eq('academic_year', year)) || []
      const students = checked(await supabase.from('students').select('id').eq('class_id', selectedClass).eq('status', 'active')) || []
      if (!students.length) throw new Error('No active students are assigned to this class.')
      if (!schedules.length) throw new Error(`No fee schedules are configured for ${year}.`)
      const studentIds = students.map((student) => student.id)
      const existingInvoices = checked(await supabase.from('fee_invoices').select('student_id, billing_month, fee_items').in('student_id', studentIds).gte('billing_month', academicYearStart(billingMonth)).lte('billing_month', monthDate)) || []
      const monthNumber = Number(billingMonth.slice(5, 7))
      const quarterDue = (monthNumber - 4 + 12) % 3 === 0
      const invoiceRows = []
      for (const student of students) {
        const studentInvoices = existingInvoices.filter((invoice) => invoice.student_id === student.id)
        if (studentInvoices.some((invoice) => invoice.billing_month === monthDate)) continue
        const previouslyBilled = new Set(studentInvoices
          .filter((invoice) => invoice.billing_month < monthDate)
          .flatMap((invoice) => Array.isArray(invoice.fee_items) ? invoice.fee_items.map((item) => item.fee_structure_id) : []))
        const feeItems = schedules.filter((item) => {
          if (item.frequency === 'monthly') return true
          if (item.frequency === 'quarterly') return quarterDue
          if (item.frequency === 'annual') return monthNumber === 4
          return !previouslyBilled.has(item.id)
        }).map((item) => ({
          fee_structure_id: item.id, fee_head: item.fee_head,
          amount: Number(item.amount), frequency: item.frequency,
        }))
        const total = feeItems.reduce((sum, item) => sum + item.amount, 0)
        if (total) invoiceRows.push({
          student_id: student.id, billing_month: monthDate, due_date: dueDate,
          fee_items: feeItems, total_amount: total, discount_amount: 0,
          paid_amount: 0, due_amount: total, status: 'unpaid',
        })
      }
      if (!invoiceRows.length) {
        setMessage('No new invoices to generate. The month may already be invoiced or have no scheduled fees.')
      } else {
        checked(await supabase.from('fee_invoices').insert(invoiceRows))
        setMessage(`${invoiceRows.length} invoice${invoiceRows.length === 1 ? '' : 's'} generated for ${billingMonth}.`)
      }
    } catch (cause) { setMessage(displayError(cause)) } finally { setBusy(false) }
  }
  return <>
    <PageHeading eyebrow="FEES & BILLING" title="Fee schedule" description="Configure class rates and generate monthly student invoices." />
    {message && <Notice tone={/added|updated|deleted|generated/.test(message) ? 'success' : 'error'}>{message}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    <div className="content-grid fee-schedule-grid">
      <section className="panel">
        <PanelHeading title={editId ? 'Edit fee head' : 'Add a fee head'} subtitle="Set the amount and billing frequency for an academic year." />
        <form className="form-grid" onSubmit={saveSchedule}>
          <Field label="Class"><select required value={selectedClass} onChange={(e) => setForm({ ...form, class_id: e.target.value })}><option value="">Select class</option>{data?.classes.map((room) => <option key={room.id} value={room.id}>{classLabel(room)}</option>)}</select></Field>
          <Field label="Academic year"><input required pattern="[0-9]{4}-[0-9]{2}" placeholder="2026-27" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} /></Field>
          <Field label="Fee head"><input required list="fee-head-options" placeholder="Tuition Fee" value={form.fee_head} onChange={(e) => setForm({ ...form, fee_head: e.target.value })} /></Field>
          <datalist id="fee-head-options"><option value="Tuition Fee" /><option value="Admission Fee" /><option value="Exam Fee" /><option value="Transport Fee" /></datalist>
          <Field label="Amount (₹)"><input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Frequency"><select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annual</option><option value="one_time">One-time</option></select></Field>
          <div className="form-actions span-2"><button className="button primary" disabled={busy || !data?.classes.length}>{busy ? 'Saving…' : editId ? 'Save changes' : 'Add fee head'}</button>{editId && <button className="button secondary" type="button" onClick={() => { setEditId(''); setForm({ ...form, fee_head: '', amount: '' }) }}>Cancel</button>}</div>
        </form>
      </section>
      <section className="panel batch-panel">
        <PanelHeading title="Generate class invoices" subtitle="One invoice per active student, with duplicate-month protection." />
        <Field label="Class"><select value={selectedClass} onChange={(e) => setForm({ ...form, class_id: e.target.value })}>{data?.classes.map((room) => <option key={room.id} value={room.id}>{classLabel(room)}</option>)}</select></Field>
        <Field label="Billing month"><input type="month" value={billingMonth} onChange={(e) => { setBillingMonth(e.target.value); setDueDate(`${e.target.value}-10`) }} /></Field>
        <Field label="Due date"><input type="date" min={`${billingMonth}-01`} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
        <button className="button primary" disabled={busy || !data?.classes.length} onClick={generateInvoices}>{busy ? 'Generating…' : 'Generate monthly invoices'}</button>
        <p className="helper-text">Monthly fees bill every month; quarterly fees bill in Apr/Jul/Oct/Jan, annual fees in April, and one-time fees only once per academic year.</p>
      </section>
    </div>
    <section className="panel table-panel">
      <PanelHeading title="Configured fee heads" subtitle={`${data?.schedules.length ?? 0} schedules`} />
      {!data ? <LoadingLine /> : data.schedules.length ? <div className="table-scroll"><table><thead><tr><th>Class</th><th>Fee head</th><th>Academic year</th><th>Frequency</th><th>Amount</th><th /></tr></thead>
        <tbody>{data.schedules.map((item) => <tr key={item.id}><td>{item.classes ? classLabel(item.classes) : '—'}</td><td><strong>{item.fee_head}</strong></td><td>{item.academic_year}</td><td className="capitalize">{item.frequency.replace('_', ' ')}</td><td>{currency(item.amount)}</td><td><button className="text-button" onClick={() => startEdit(item)}>Edit</button><button className="text-button danger-text" onClick={() => removeSchedule(item)}>Delete</button></td></tr>)}</tbody></table></div>
        : <EmptyState title="No fee schedules yet" detail="Add a fee head above to start billing this class." />}
    </section>
  </>
}

function FeePayments() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [paymentInvoice, setPaymentInvoice] = useState(null)
  const [receiptUrl, setReceiptUrl] = useState('')
  const { data, error, reload } = usePageData(async () => {
    const invoices = checked(await supabase.from('fee_invoices')
      .select('*, students(id, admission_no, full_name, father_name, mother_name, parent_phone)')
      .order('billing_month', { ascending: false })) || []
    return { invoices }
  })
  const visibleInvoices = useMemo(() => (data?.invoices || []).filter((invoice) => {
    const student = invoice.students || {}
    const searchText = `${student.full_name || ''} ${student.admission_no || ''}`.toLowerCase()
    const matchSearch = !query || searchText.includes(query.toLowerCase())
    const overdue = Number(invoice.due_amount) > 0 && invoice.due_date < todayISO()
    const matchFilter = filter === 'all' || (filter === 'paid' && invoice.status === 'paid')
      || (filter === 'unpaid' && invoice.status !== 'paid') || (filter === 'overdue' && overdue)
    return matchSearch && matchFilter
  }), [data, query, filter])
  function exportLedger() {
    const headers = ['invoice_no', 'student_name', 'admission_no', 'billing_month', 'total_amount', 'discount_amount', 'paid_amount', 'due_amount', 'status', 'due_date']
    const csv = [headers.join(','), ...visibleInvoices.map((invoice) => headers.map((key) => {
      const student = invoice.students || {}
      const value = key === 'student_name' ? student.full_name : key === 'admission_no' ? student.admission_no : invoice[key]
      return csvCell(value)
    }).join(','))].join('\r\n')
    downloadFile('fee-ledger.csv', csv, 'text/csv;charset=utf-8')
  }
  return <>
    <PageHeading eyebrow="FEES & BILLING" title="Fee collection & ledger" description="Find students, collect payments and track outstanding invoices." actions={<button className="button secondary" onClick={exportLedger}>↓ Export CSV</button>} />
    {receiptUrl && <Notice tone="success">Payment recorded. <a className="notice-link" href={receiptUrl}>Open receipt / invoice</a></Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    <section className="panel ledger-toolbar">
      <input className="search-input" placeholder="Search student name or admission no…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <select aria-label="Filter invoices" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All invoices</option><option value="paid">Paid</option><option value="unpaid">Unpaid / partial</option><option value="overdue">Overdue</option></select>
      <span className="ledger-count">{visibleInvoices.length} invoices</span>
    </section>
    <section className="panel table-panel">
      {!data ? <LoadingLine /> : visibleInvoices.length ? <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Student</th><th>Billing month</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Due date</th><th /></tr></thead>
        <tbody>{visibleInvoices.map((invoice) => {
          const student = invoice.students || {}
          const overdue = Number(invoice.due_amount) > 0 && invoice.due_date < todayISO()
          return <tr key={invoice.id}><td className="mono">{invoice.invoice_no}</td><td><strong>{student.full_name || 'Student'}</strong><small className="table-sub">{student.admission_no}</small></td>
            <td>{invoice.billing_month.slice(0, 7)}</td><td>{currency(invoice.total_amount - invoice.discount_amount)}</td><td>{currency(invoice.paid_amount)}</td><td><strong>{currency(invoice.due_amount)}</strong></td>
            <td><span className={`status-pill ${invoice.status === 'paid' ? 'good' : overdue ? 'overdue' : 'muted-pill'}`}>{overdue ? 'Overdue' : invoice.status}</span></td><td>{invoice.due_date}</td>
            <td className="ledger-actions">{Number(invoice.due_amount) > 0 && <button className="text-button" onClick={() => { setReceiptUrl(''); setPaymentInvoice(invoice) }}>Collect</button>}<a className="text-button" href={`/dashboard/fees/invoice/${invoice.id}`}>Receipt</a></td></tr>
        })}</tbody></table></div>
        : <EmptyState title="No invoices match" detail={data.invoices.length ? 'Try another search or ledger filter.' : 'Generate class invoices from Fee Schedule first.'} />}
    </section>
    {paymentInvoice && <PaymentDialog invoice={paymentInvoice} onClose={() => setPaymentInvoice(null)} onSuccess={(paymentId) => {
      const href = `/dashboard/fees/invoice/${paymentInvoice.id}?payment=${paymentId}`
      setPaymentInvoice(null); setReceiptUrl(href); reload()
    }} />}
  </>
}

function PaymentDialog({ invoice, onClose, onSuccess }) {
  const [amount, setAmount] = useState(String(invoice.due_amount))
  const [mode, setMode] = useState('cash')
  const [reference, setReference] = useState('')
  const [paymentDate, setPaymentDate] = useState(todayISO())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const paymentId = checked(await supabase.rpc('record_fee_payment', {
        p_invoice_id: invoice.id, p_amount: Number(amount), p_payment_mode: mode,
        p_transaction_ref: reference.trim(), p_payment_date: paymentDate,
      }))
      onSuccess(paymentId)
    } catch (cause) { setError(displayError(cause)) } finally { setBusy(false) }
  }
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="payment-dialog" role="dialog" aria-modal="true" aria-labelledby="payment-title">
      <div className="dialog-heading"><div><span className="eyebrow">COLLECT PAYMENT</span><h2 id="payment-title">{invoice.students?.full_name || 'Student'}</h2><p>{invoice.invoice_no} · Balance {currency(invoice.due_amount)}</p></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}>×</button></div>
      <form className="form-stack" onSubmit={submit}>
        <Field label="Amount received (₹)"><input required type="number" min="0.01" max={invoice.due_amount} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Payment mode"><select value={mode} onChange={(e) => setMode(e.target.value)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option></select></Field>
        {mode !== 'cash' && <Field label="Transaction reference"><input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UPI / bank reference" /></Field>}
        <Field label="Payment date"><input required type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} /></Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="dialog-actions"><button className="button secondary" type="button" onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Recording…' : 'Record payment'}</button></div>
      </form>
    </section>
  </div>
}

function FeeInvoice({ invoiceId }) {
  const selectedPaymentId = new URLSearchParams(window.location.search).get('payment')
  const { data, error } = usePageData(async () => {
    const invoice = checked(await supabase.from('fee_invoices')
      .select('*, students(id, admission_no, full_name, father_name, mother_name, parent_phone, village_address, classes(name, section))')
      .eq('id', invoiceId).single())
    const payments = checked(await supabase.from('fee_payments').select('id, receipt_no, amount_paid, payment_mode, transaction_ref, payment_date, collected_by')
      .eq('invoice_id', invoiceId).order('payment_date', { ascending: false }).order('created_at', { ascending: false })) || []
    return { invoice, payments }
  }, [invoiceId])
  if (error) return <><PageHeading eyebrow="FEES & BILLING" title="Invoice / receipt" /><Notice tone="error">{error}</Notice></>
  if (!data) return <><PageHeading eyebrow="FEES & BILLING" title="Invoice / receipt" /><LoadingLine /></>
  const { invoice, payments } = data
  const payment = payments.find((item) => item.id === selectedPaymentId) || payments[0]
  const student = invoice.students || {}
  const parentNames = [student.father_name && `Father: ${student.father_name}`, student.mother_name && `Mother: ${student.mother_name}`].filter(Boolean).join(' · ') || '—'
  const feeItems = Array.isArray(invoice.fee_items) ? invoice.fee_items : []
  const shareText = [
    'Balchand P P Public School',
    `Student: ${student.full_name || ''} (${student.admission_no || ''})`,
    `Invoice: ${invoice.invoice_no}`,
    payment ? `Receipt: ${payment.receipt_no} · Received ${currency(payment.amount_paid)}` : `Invoice balance: ${currency(invoice.due_amount)}`,
    `Total paid: ${currency(invoice.paid_amount)} · Balance: ${currency(invoice.due_amount)}`,
  ].join('\n')
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`
  return <>
    <div className="receipt-toolbar no-print">
      <a className="button secondary" href="/dashboard/fees/payments">← Fee ledger</a>
      <div><a className="button secondary" href={whatsappUrl} target="_blank" rel="noreferrer">Share summary on WhatsApp</a><button className="button primary" onClick={() => window.print()}>Print / Save PDF</button></div>
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    <article className="fee-receipt">
      <header className="receipt-school">
        <div className="receipt-logo">B</div>
        <div><h1>Balchand P P Public School</h1><p>Kukuripur, Bhatpara, Muhammadabad Gohna, Uttar Pradesh</p><p className="receipt-tagline">OFFICIAL FEE {payment ? 'RECEIPT' : 'INVOICE'}</p></div>
      </header>
      <div className="receipt-title-row"><div><span className="receipt-label">{payment ? 'RECEIPT NO.' : 'INVOICE NO.'}</span><strong>{payment?.receipt_no || invoice.invoice_no}</strong></div><div><span className="receipt-label">BILLING MONTH</span><strong>{new Date(`${invoice.billing_month}T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</strong></div><div><span className="receipt-label">{payment ? 'PAYMENT DATE' : 'DUE DATE'}</span><strong>{payment?.payment_date || invoice.due_date}</strong></div></div>
      <section className="receipt-student">
        <div><span className="receipt-label">STUDENT</span><strong>{student.full_name || '—'}</strong><small>Admission no. {student.admission_no || '—'}</small></div>
        <div><span className="receipt-label">PARENT / GUARDIAN</span><strong>{parentNames}</strong><small>{student.parent_phone || '—'}</small></div>
        <div><span className="receipt-label">CLASS</span><strong>{student.classes ? classLabel(student.classes) : '—'}</strong><small>{student.village_address || ''}</small></div>
      </section>
      <table className="receipt-items"><thead><tr><th>#</th><th>Fee description</th><th>Frequency</th><th>Amount</th></tr></thead>
        <tbody>{feeItems.map((item, index) => <tr key={`${item.fee_structure_id || item.fee_head}-${index}`}><td>{index + 1}</td><td>{item.fee_head}</td><td className="capitalize">{(item.frequency || '').replace('_', ' ')}</td><td>{currency(item.amount)}</td></tr>)}
          {!feeItems.length && <tr><td>1</td><td>School fees</td><td>—</td><td>{currency(invoice.total_amount)}</td></tr>}</tbody>
      </table>
      <div className="receipt-bottom">
        <div className="receipt-payment-info">
          {payment && <><span className="receipt-label">PAYMENT METHOD</span><strong className="capitalize">{payment.payment_mode.replace('_', ' ')}</strong>{payment.transaction_ref && <small>Ref: {payment.transaction_ref}</small>}</>}
          {payments.length > 1 && <div className="receipt-history"><span className="receipt-label">PAYMENT HISTORY</span>{payments.map((item) => <small key={item.id}>{item.payment_date} · {item.receipt_no} · {currency(item.amount_paid)}</small>)}</div>}
        </div>
        <div className="receipt-totals"><div><span>Invoice total</span><strong>{currency(invoice.total_amount)}</strong></div>
          {Number(invoice.discount_amount) > 0 && <div><span>Discount</span><strong>− {currency(invoice.discount_amount)}</strong></div>}
          <div><span>Total paid</span><strong>{currency(invoice.paid_amount)}</strong></div><div className="receipt-balance"><span>Balance due</span><strong>{currency(invoice.due_amount)}</strong></div></div>
      </div>
      <footer className="receipt-footer"><div><strong>Thank you</strong><p>Please keep this receipt for your records.</p></div><div className="signature"><span>Authorized Signatory</span><small>Balchand P P Public School</small></div></footer>
      <div className="receipt-status"><span>Invoice status: <strong className="capitalize">{invoice.status}</strong></span><span>Due date: {invoice.due_date}</span></div>
    </article>
  </>
}

function PanelHeading({ title, subtitle }) {
  return <div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>
}

function Metric({ label, value }) {
  return <div className="metric-card"><span>{label}</span><strong>{value}</strong></div>
}

function LoadingLine() {
  return <div className="loading-line">Loading records…</div>
}

function EmptyState({ title, detail }) {
  return <div className="empty-state"><span>◎</span><strong>{title}</strong><p>{detail}</p></div>
}

function csvCell(value) {
  const text = value == null ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function parseCsv(text) {
  const rows = []
  let row = []; let cell = ''; let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++ }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { row.push(cell.trim()); cell = '' }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row)
      row = []; cell = ''
    } else cell += char
  }
  if (cell || row.length) { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row) }
  const headers = rows.shift()?.map((header, index) => (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim().toLowerCase()) || []
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] || ''])))
}

function downloadFile(filename, content, type) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([content], { type }))
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default App
