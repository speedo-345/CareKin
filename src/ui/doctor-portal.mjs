import { el, createButton, createTopBar, createIcon, attachCapsLockHint } from './components.mjs';

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const root = document.getElementById('doctor-app');
const params = new URLSearchParams(window.location.search);

const state = {
  session: null,
  patients: [],
  selectedPatientId: null,
  selectedDetail: null,
  notice: '',
  error: '',
  tab: params.get('invite') ? 'invite' : 'login',
  loginForm: { email: params.get('email') || '', password: '' },
  inviteForm: {
    email: params.get('email') || '',
    inviteCode: params.get('invite') || '',
    name: '',
    password: ''
  },
  noteForm: { category: 'Hospital follow-up', date: new Date().toISOString().slice(0, 10), text: '' }
};

async function loadState() {
  try {
    state.session = await apiJson('/api/auth/session');
    if (state.session.authenticated && state.session.user?.role === 'doctor') {
      const list = await apiJson('/api/doctor/patients');
      state.patients = list.patients || [];
      if (state.patients.length > 0) {
        state.selectedPatientId = state.selectedPatientId && state.patients.some((p) => p.id === state.selectedPatientId)
          ? state.selectedPatientId
          : state.patients[0].id;
        state.selectedDetail = await apiJson(`/api/doctor/patients/${encodeURIComponent(state.selectedPatientId)}`);
      } else {
        state.selectedPatientId = null;
        state.selectedDetail = null;
      }
    } else {
      state.patients = [];
      state.selectedDetail = null;
    }
  } catch (err) {
    state.error = err.message;
  }
  renderPortal();
}

function renderAuthGate() {
  const isInvite = state.tab === 'invite';

  const submitAuth = async () => {
    state.error = '';
    state.notice = '';
    try {
      if (isInvite) {
        await apiJson('/api/auth/accept-doctor-invite', {
          method: 'POST',
          body: JSON.stringify(state.inviteForm)
        });
        state.notice = 'Invite verified and patient access activated.';
      } else {
        await apiJson('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(state.loginForm)
        });
        state.notice = 'Signed in.';
      }
      await loadState();
    } catch (err) {
      state.error = err.message;
      renderPortal();
    }
  };
  const onEnterSubmit = (e) => { if (e.key === 'Enter') submitAuth(); };

  const loginEmail = el('input', {
    id: 'doc-login-email',
    type: 'email',
    className: 'fp-input',
    value: state.loginForm.email,
    placeholder: 'doctor@hospital.org',
    onInput: (e) => { state.loginForm.email = e.target.value; },
    onKeydown: onEnterSubmit
  });
  const loginPass = el('input', {
    id: 'doc-login-password',
    type: 'password',
    className: 'fp-input',
    value: state.loginForm.password,
    onInput: (e) => { state.loginForm.password = e.target.value; },
    onKeydown: onEnterSubmit
  });
  const loginCapsHint = attachCapsLockHint(loginPass);

  const invEmail = el('input', {
    id: 'doc-inv-email',
    type: 'email',
    className: 'fp-input',
    value: state.inviteForm.email,
    placeholder: 'Exact email authorized by caregiver',
    onInput: (e) => { state.inviteForm.email = e.target.value; },
    onKeydown: onEnterSubmit
  });
  const invCode = el('input', {
    id: 'doc-inv-code',
    type: 'text',
    className: 'fp-input',
    value: state.inviteForm.inviteCode,
    placeholder: 'e.g. FP-A1B2C3-D4E5F6',
    onInput: (e) => { state.inviteForm.inviteCode = e.target.value; },
    onKeydown: onEnterSubmit
  });
  const invName = el('input', {
    id: 'doc-inv-name',
    type: 'text',
    className: 'fp-input',
    value: state.inviteForm.name,
    placeholder: 'e.g. Dr. A. Sen',
    onInput: (e) => { state.inviteForm.name = e.target.value; },
    onKeydown: onEnterSubmit
  });
  const invPass = el('input', {
    id: 'doc-inv-pass',
    type: 'password',
    className: 'fp-input',
    value: state.inviteForm.password,
    placeholder: 'Create password (min 8 chars)',
    onInput: (e) => { state.inviteForm.password = e.target.value; },
    onKeydown: onEnterSubmit
  });
  const invCapsHint = attachCapsLockHint(invPass);

  return el(
    'section',
    { className: 'fp-card' },
    el('h1', { className: 'fp-prompt-heading', tabindex: '-1' }, 'Authorized Doctor Portal'),
    el(
      'p',
      { className: 'fp-subtitle' },
      'Access is strictly limited to doctors explicitly invited by a patient’s caregiver. Sign in with your email, or redeem your single-use invite code.'
    ),
    el(
      'div',
      { className: 'fp-actions-row' },
      createButton({
        label: 'Doctor sign in',
        variant: isInvite ? 'subtle' : 'primary',
        focusId: 'doc:tab-login',
        onClick: () => { state.tab = 'login'; state.error = ''; renderPortal(); }
      }),
      createButton({
        label: 'Redeem caregiver invite',
        variant: isInvite ? 'primary' : 'subtle',
        focusId: 'doc:tab-invite',
        onClick: () => { state.tab = 'invite'; state.error = ''; renderPortal(); }
      })
    ),
    isInvite
      ? el(
          'div',
          { className: 'fp-form-grid' },
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-inv-email' }, 'Authorized doctor email'), invEmail),
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-inv-code' }, 'One-time invite code'), invCode),
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-inv-name' }, 'Your full name'), invName),
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-inv-pass' }, 'Password (new or existing)'), invPass, invCapsHint)
        )
      : el(
          'div',
          { className: 'fp-form-grid' },
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-login-email' }, 'Doctor email'), loginEmail),
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-login-password' }, 'Password'), loginPass, loginCapsHint)
        ),
    el(
      'div',
      { className: 'fp-actions-row' },
      createButton({
        label: isInvite ? 'Verify invite & sign in' : 'Sign in to Doctor Portal',
        icon: 'check',
        variant: 'primary',
        focusId: 'doc:submit',
        onClick: submitAuth
      }),
      state.session?.devBypassAllowed
        ? createButton({
            label: 'Dev bypass doctor sign-in (dev only)',
            variant: 'subtle',
            focusId: 'doc:dev-bypass',
            onClick: async () => {
              try {
                await apiJson('/api/auth/dev-bypass', {
                  method: 'POST',
                  body: JSON.stringify({ role: 'doctor' })
                });
                state.notice = 'Signed in via development-only auth bypass.';
                await loadState();
              } catch (err) {
                state.error = err.message;
                renderPortal();
              }
            }
          })
        : null
    )
  );
}

function renderDoctorDashboard() {
  const user = state.session.user;
  if (user.role !== 'doctor') {
    return el(
      'section',
      { className: 'fp-card' },
      el('h1', { className: 'fp-prompt-heading' }, 'Caregiver account signed in'),
      el('p', { className: 'fp-subtitle' }, `Currently signed in as ${user.email} (${user.role}). Only verified doctor accounts can access the Doctor Portal.`),
      createButton({
        label: 'Sign out to switch account',
        variant: 'primary',
        onClick: async () => {
          await apiJson('/api/auth/logout', { method: 'POST' });
          await loadState();
        }
      })
    );
  }

  const detail = state.selectedDetail;
  const profile = detail?.patient?.profile || {};
  const meds = Array.isArray(profile.medications) ? profile.medications : [];
  const summaries = Array.isArray(detail?.patient?.summaries) ? detail.patient.summaries : [];
  const notes = Array.isArray(detail?.clinicalNotes) ? detail.clinicalNotes : [];

  const noteCat = el('select', {
    id: 'doc-note-cat',
    className: 'fp-select',
    onChange: (e) => { state.noteForm.category = e.target.value; }
  }, ['Hospital follow-up', 'Medication review', 'Support & communication'].map((c) =>
    el('option', { value: c, selected: c === state.noteForm.category }, c)
  ));
  const noteDate = el('input', {
    id: 'doc-note-date',
    type: 'date',
    className: 'fp-input',
    value: state.noteForm.date,
    onInput: (e) => { state.noteForm.date = e.target.value; }
  });
  const noteText = el('textarea', {
    id: 'doc-note-text',
    className: 'fp-textarea',
    value: state.noteForm.text,
    placeholder: 'Write clinician follow-up observations...',
    onInput: (e) => { state.noteForm.text = e.target.value; }
  });

  return el(
    'div',
    { style: 'display:flex;flex-direction:column;gap:16px;' },
    el(
      'section',
      { className: 'fp-card' },
      el('div', { className: 'fp-clip-header' },
        el('div', {},
          el('h1', { className: 'fp-prompt-heading' }, `Welcome, ${user.name}`),
          el('p', { className: 'fp-subtitle' }, `${user.email}${user.clinicId ? ` · ID: ${user.clinicId}` : ''}`)
        ),
        createButton({
          label: 'Sign out',
          variant: 'subtle',
          focusId: 'doc:logout',
          onClick: async () => {
            await apiJson('/api/auth/logout', { method: 'POST' });
            state.notice = 'Signed out.';
            await loadState();
          }
        })
      ),
      state.patients.length === 0
        ? el('p', { className: 'fp-help-text' }, 'No active patient authorizations found for your email yet. Ask the caregiver to authorize your exact email and sync.')
        : el(
            'div',
            { className: 'fp-field' },
            el('label', { className: 'fp-label', for: 'doc-patient-select' }, 'Authorized patient'),
            el(
              'select',
              {
                id: 'doc-patient-select',
                className: 'fp-select',
                onChange: async (e) => {
                  state.selectedPatientId = e.target.value;
                  await loadState();
                }
              },
              state.patients.map((p) =>
                el('option', { value: p.id, selected: p.id === state.selectedPatientId }, p.preferredName)
              )
            )
          )
    ),
    detail
      ? el(
          'section',
          { className: 'fp-card' },
          el('h2', { className: 'fp-section-title' }, createIcon('check', 22), `Patient record: ${profile.preferredName || 'Unnamed patient'}`),
          el('div', { className: 'fp-stat-grid' },
            el('div', { className: 'fp-stat-card' },
              el('span', { className: 'fp-stat-label' }, 'Medical & dementia history'),
              el('span', { className: 'fp-stat-note' }, profile.medicalHistory || 'Not entered yet')
            ),
            el('div', { className: 'fp-stat-card' },
              el('span', { className: 'fp-stat-label' }, 'Allergies & cautions'),
              el('span', { className: 'fp-stat-note' }, profile.allergies || 'None listed')
            ),
            el('div', { className: 'fp-stat-card' },
              el('span', { className: 'fp-stat-label' }, 'Accommodations'),
              el('span', { className: 'fp-stat-note' }, `Language: ${profile.locale || 'en'} · Hearing: ${profile.hearingSupport || 'standard'} · Vision: ${profile.visionSupport || 'standard'}`)
            ),
            el('div', { className: 'fp-stat-card' },
              el('span', { className: 'fp-stat-label' }, 'Caregiver notes'),
              el('span', { className: 'fp-stat-note' }, profile.caregiverNotes || 'None')
            )
          ),
          el('h3', { className: 'fp-round-title' }, 'Current medications'),
          meds.length === 0
            ? el('p', { className: 'fp-help-text' }, 'No medications entered by caregiver yet.')
            : el(
                'dl',
                { className: 'fp-summary-list' },
                meds.map((m) =>
                  el(
                    'div',
                    { className: 'fp-summary-item' },
                    el('dt', {}, `${m.name}${m.dosage ? ` (${m.dosage})` : ''}`),
                    el('dd', {}, `${m.schedule || 'Daily'}${m.notes ? ` · ${m.notes}` : ''}`)
                  )
                )
              ),
          el('h3', { className: 'fp-round-title' }, `Activity participation (${summaries.length} session(s))`),
          summaries.length === 0
            ? el('p', { className: 'fp-help-text' }, 'No synced game sessions yet.')
            : el(
                'dl',
                { className: 'fp-summary-list' },
                summaries.slice(0, 12).map((s) =>
                  el(
                    'div',
                    { className: 'fp-summary-item' },
                    el('dt', {}, `${s.localDate || ''} — ${s.routineTitle || s.gameId || 'Activity'}`),
                    el('dd', {}, `${s.result || s.outcome || 'finished'} (${s.attemptedRounds ?? 0} rounds, ${s.hintsRequested ?? 0} hints)`)
                  )
                )
              ),
          el('h3', { className: 'fp-round-title' }, 'Clinician follow-up notes'),
          notes.length === 0
            ? el('p', { className: 'fp-help-text' }, 'No clinician notes saved yet.')
            : el(
                'div',
                { className: 'fp-people-list' },
                notes.map((n) =>
                  el(
                    'article',
                    { className: 'fp-observation-card' },
                    el('strong', {}, `${n.category} · ${n.authorName} (${n.date})`),
                    el('p', { className: 'fp-caption-text' }, n.text)
                  )
                )
              ),
          el(
            'div',
            { className: 'fp-round-editor' },
            el('h4', { className: 'fp-round-title' }, 'Add clinician follow-up note'),
            el(
              'div',
              { className: 'fp-form-grid' },
              el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-note-cat' }, 'Category'), noteCat),
              el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-note-date' }, 'Date'), noteDate)
            ),
            el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'doc-note-text' }, 'Clinical note'), noteText),
            createButton({
              label: 'Save clinician note',
              icon: 'check',
              variant: 'primary',
              focusId: 'doc:save-note',
              onClick: async () => {
                state.error = '';
                try {
                  await apiJson(`/api/doctor/patients/${encodeURIComponent(detail.patient.id)}/notes`, {
                    method: 'POST',
                    body: JSON.stringify(state.noteForm)
                  });
                  state.noteForm.text = '';
                  state.notice = 'Clinician note saved to database.';
                  await loadState();
                } catch (err) {
                  state.error = err.message;
                  renderPortal();
                }
              }
            })
          )
        )
      : null
  );
}

function renderPortal() {
  const db = state.session?.database;
  const dbText = db?.connected ? 'MongoDB Atlas connected' : 'Local dev store';
  root.replaceChildren(
    createTopBar({
      brandText: `Familiar Play · Doctor Portal (${dbText})`,
      actions: [el('a', { href: '/', className: 'fp-btn fp-btn--subtle' }, 'Back to App')]
    }),
    state.error ? el('div', { className: 'fp-error-banner', role: 'alert' }, state.error) : null,
    state.notice ? el('div', { className: 'fp-notice-banner', role: 'status' }, state.notice) : null,
    !state.session?.authenticated ? renderAuthGate() : renderDoctorDashboard()
  );
}

void loadState();
