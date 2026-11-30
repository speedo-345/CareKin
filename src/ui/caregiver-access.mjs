import { el, createButton, createIcon, attachCapsLockHint } from './components.mjs';

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

/**
 * Caregiver cloud account, MongoDB Atlas sync, and per-doctor invite/revocation controls.
 */
export function buildCaregiverAccessSection({ cgState, getView }) {
  const host = el('section', { className: 'fp-section', 'aria-labelledby': 'fp-cg-access-h' });
  const statusBannerHost = el('div', { dataset: { region: 'cg-access-status' } });
  const bodyHost = el('div', { style: 'display:flex;flex-direction:column;gap:14px;' });

  const state = {
    loading: true,
    session: null,
    grants: [],
    auditLogs: [],
    lastInvite: null,
    notice: '',
    error: '',
    mode: 'login',
    authForm: { name: '', email: '', password: '' },
    doctorForm: { doctorName: '', doctorEmail: '', clinicId: '' }
  };

  function setStatus(notice = '', error = '') {
    state.notice = notice;
    state.error = error;
    statusBannerHost.replaceChildren();
    if (error) {
      statusBannerHost.appendChild(el('div', { className: 'fp-error-banner', role: 'alert' }, error));
    } else if (notice) {
      statusBannerHost.appendChild(el('div', { className: 'fp-notice-banner', role: 'status' }, notice));
    }
  }

  async function refreshAll() {
    state.loading = true;
    renderBody();
    try {
      const session = await apiJson('/api/auth/session');
      state.session = session;
      if (session.authenticated && session.user?.role === 'caregiver') {
        const data = await apiJson('/api/patient/state');
        state.grants = data.doctorGrants || [];
        state.auditLogs = data.auditLogs || [];
      } else {
        state.grants = [];
        state.auditLogs = [];
      }
      setStatus(state.notice, '');
    } catch (err) {
      setStatus('', err.message);
    } finally {
      state.loading = false;
      renderBody();
    }
  }

  async function syncPatientToDatabase() {
    const view = getView();
    const profile = cgState.savedPreviewProfile || cgState.draftProfile || view?.data?.profile || {};
    const assignedTasks = cgState.draftTasks || view?.data?.assignedTasks || [];
    const summaries = Array.isArray(view?.data?.summaries) ? view.data.summaries : [];
    const schedule = cgState.draftSchedule || view?.data?.schedule || {};
    setStatus('Syncing patient history, medications & reports to database...', '');
    try {
      await apiJson('/api/patient/sync', {
        method: 'POST',
        body: JSON.stringify({ profile, assignedTasks, summaries, schedule })
      });
      await refreshAll();
      setStatus('Patient medical history, medications, tasks, and activity summaries synced to the server database.');
    } catch (err) {
      setStatus('', err.message);
    }
  }

  cgState.syncPatientToDatabase = syncPatientToDatabase;

  function renderDbBadge() {
    const db = state.session?.database;
    if (!db) return null;
    if (db.connected) {
      return el('span', { className: 'fp-progress-pill' }, 'MongoDB Atlas connected');
    }
    return el(
      'span',
      { className: 'fp-badge-preview' },
      db.configured ? 'MongoDB configured (disconnected)' : 'Local dev store (set MONGODB_URI in .env for Atlas)'
    );
  }

  function renderAuthForm() {
    const isRegister = state.mode === 'register';
    const nameInput = el('input', {
      id: 'fp-cg-auth-name',
      type: 'text',
      className: 'fp-input',
      value: state.authForm.name,
      placeholder: 'e.g. Meera Sharma',
      onInput: (e) => { state.authForm.name = e.target.value; }
    });
    const emailInput = el('input', {
      id: 'fp-cg-auth-email',
      type: 'email',
      className: 'fp-input',
      value: state.authForm.email,
      placeholder: 'caregiver@example.com',
      onInput: (e) => { state.authForm.email = e.target.value; }
    });
    const passInput = el('input', {
      id: 'fp-cg-auth-password',
      type: 'password',
      className: 'fp-input',
      value: state.authForm.password,
      placeholder: 'Minimum 8 characters',
      onInput: (e) => { state.authForm.password = e.target.value; },
      onKeydown: (e) => { if (e.key === 'Enter') submit(); }
    });
    const capsHint = attachCapsLockHint(passInput);

    const submit = async () => {
      setStatus('', '');
      try {
        const endpoint = isRegister ? '/api/auth/register-caregiver' : '/api/auth/login';
        const payload = isRegister
          ? { name: state.authForm.name, email: state.authForm.email, password: state.authForm.password }
          : { email: state.authForm.email, password: state.authForm.password };
        await apiJson(endpoint, { method: 'POST', body: JSON.stringify(payload) });
        state.authForm.password = '';
        await refreshAll();
        setStatus(isRegister ? 'Caregiver account created and signed in.' : 'Signed in as caregiver.');
      } catch (err) {
        setStatus('', err.message);
      }
    };

    emailInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });

    return el(
      'div',
      { className: 'fp-round-editor' },
      el('h3', { className: 'fp-round-title' }, isRegister ? 'Create caregiver account' : 'Caregiver sign in'),
      el(
        'p',
        { className: 'fp-help-text' },
        'Sign in to sync patient medical history, medications, and reports to the database, and to authorize a specific doctor.'
      ),
      el(
        'div',
        { className: 'fp-form-grid' },
        isRegister
          ? el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'fp-cg-auth-name' }, 'Your name'), nameInput)
          : null,
        el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'fp-cg-auth-email' }, 'Caregiver email'), emailInput),
        el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'fp-cg-auth-password' }, 'Password'), passInput, capsHint)
      ),
      el(
        'div',
        { className: 'fp-actions-row' },
        createButton({
          label: isRegister ? 'Create account & sign in' : 'Sign in',
          icon: 'check',
          variant: 'primary',
          focusId: 'access:submit-auth',
          onClick: submit
        }),
        createButton({
          label: isRegister ? 'Already have an account? Sign in' : 'New caregiver? Create account',
          variant: 'subtle',
          focusId: 'access:toggle-auth-mode',
          onClick: () => {
            state.mode = isRegister ? 'login' : 'register';
            setStatus('', '');
            renderBody();
          }
        }),
        state.session?.devBypassAllowed
          ? createButton({
              label: 'Dev bypass sign-in (dev only)',
              variant: 'subtle',
              focusId: 'access:dev-bypass',
              onClick: async () => {
                try {
                  await apiJson('/api/auth/dev-bypass', {
                    method: 'POST',
                    body: JSON.stringify({ role: 'caregiver' })
                  });
                  await refreshAll();
                  setStatus('Signed in via development-only auth bypass.');
                } catch (err) {
                  setStatus('', err.message);
                }
              }
            })
          : null,
        el('a', { href: '/doctor.html', className: 'fp-btn fp-btn--subtle' }, 'Open Doctor Portal')
      )
    );
  }

  function renderAuthenticatedCaregiver() {
    const user = state.session.user;
    if (user.role !== 'caregiver') {
      return el(
        'div',
        { className: 'fp-round-editor' },
        el('p', { className: 'fp-help-text' }, `Signed in as ${user.email} (${user.role}). Sign out to manage caregiver patient records.`),
        el(
          'div',
          { className: 'fp-actions-row' },
          el('a', { href: '/doctor.html', className: 'fp-btn fp-btn--primary' }, 'Go to Doctor Portal'),
          createButton({
            label: 'Sign out',
            variant: 'subtle',
            focusId: 'access:logout',
            onClick: async () => {
              await apiJson('/api/auth/logout', { method: 'POST' });
              await refreshAll();
            }
          })
        )
      );
    }

    const docNameInput = el('input', {
      id: 'fp-doc-grant-name',
      type: 'text',
      className: 'fp-input',
      value: state.doctorForm.doctorName,
      placeholder: 'e.g. Dr. A. Sen',
      onInput: (e) => { state.doctorForm.doctorName = e.target.value; }
    });
    const docEmailInput = el('input', {
      id: 'fp-doc-grant-email',
      type: 'email',
      className: 'fp-input',
      value: state.doctorForm.doctorEmail,
      placeholder: 'dr.sen@hospital.org',
      onInput: (e) => { state.doctorForm.doctorEmail = e.target.value; }
    });
    const clinicInput = el('input', {
      id: 'fp-doc-grant-clinic',
      type: 'text',
      className: 'fp-input',
      value: state.doctorForm.clinicId,
      placeholder: 'Optional clinic or MCI/NMC reg ID',
      onInput: (e) => { state.doctorForm.clinicId = e.target.value; }
    });

    const authorizeDoctor = async () => {
      setStatus('', '');
      try {
        const res = await apiJson('/api/doctor-grants', {
          method: 'POST',
          body: JSON.stringify(state.doctorForm)
        });
        state.lastInvite = res;
        state.doctorForm = { doctorName: '', doctorEmail: '', clinicId: '' };
        await refreshAll();
        setStatus(`Created single-use invite for ${res.grant.doctorEmail}. Share the invite code with that doctor only.`);
      } catch (err) {
        setStatus('', err.message);
      }
    };

    return el(
      'div',
      { style: 'display:flex;flex-direction:column;gap:14px;' },
      el(
        'div',
        { className: 'fp-round-editor' },
        el('div', { className: 'fp-clip-header' },
          el('div', {},
            el('strong', {}, `Signed in as ${user.name}`),
            el('p', { className: 'fp-help-text' }, user.email)
          ),
          el('div', { className: 'fp-actions-row' },
            createButton({
              label: 'Sync data to database',
              icon: 'check',
              variant: 'primary',
              focusId: 'access:sync-db',
              onClick: syncPatientToDatabase
            }),
            el('a', { href: '/doctor.html', className: 'fp-btn fp-btn--subtle' }, 'Open Doctor Portal'),
            createButton({
              label: 'Sign out',
              variant: 'subtle',
              focusId: 'access:logout',
              onClick: async () => {
                await apiJson('/api/auth/logout', { method: 'POST' });
                state.lastInvite = null;
                await refreshAll();
                setStatus('Signed out.');
              }
            })
          )
        )
      ),
      el(
        'div',
        { className: 'fp-round-editor' },
        el('h3', { className: 'fp-round-title' }, 'Authorize a specific doctor'),
        el(
          'p',
          { className: 'fp-help-text' },
          'Only the exact doctor email you enter here can redeem the one-time invite code, create their own password, and view this patient’s medical history, medications, and report.'
        ),
        el(
          'div',
          { className: 'fp-form-grid' },
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'fp-doc-grant-name' }, 'Doctor name'), docNameInput),
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'fp-doc-grant-email' }, 'Doctor email (exact allowlist)'), docEmailInput),
          el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'fp-doc-grant-clinic' }, 'Hospital / Registration ID (optional)'), clinicInput)
        ),
        el(
          'div',
          { className: 'fp-actions-row' },
          createButton({
            label: 'Authorize doctor & generate invite code',
            icon: 'check',
            variant: 'primary',
            focusId: 'access:grant-doctor',
            onClick: authorizeDoctor
          })
        ),
        state.lastInvite
          ? el(
              'div',
              { className: 'fp-hint-box', role: 'status' },
              el('p', { className: 'fp-hint-title' }, 'One-time doctor invite (shown once)'),
              el('p', { className: 'fp-hint-text' }, `Doctor: ${state.lastInvite.grant.doctorEmail} · Code: ${state.lastInvite.inviteCode}`),
              el('a', { href: state.lastInvite.doctorPortalUrl, className: 'fp-btn fp-btn--subtle' }, 'Open prefilled Doctor Portal link')
            )
          : null,
        state.grants.length > 0
          ? el(
              'div',
              { className: 'fp-people-list' },
              state.grants.map((g) =>
                el(
                  'div',
                  { className: 'fp-person-card' },
                  el(
                    'div',
                    { className: 'fp-person-info' },
                    el('strong', {}, `${g.doctorName} (${g.doctorEmail})`),
                    el(
                      'span',
                      { className: 'fp-help-text' },
                      `Status: ${g.status === 'active' ? 'Active' : g.status === 'revoked' ? 'Revoked' : 'Pending invite'}${g.clinicId ? ` · ID: ${g.clinicId}` : ''}`
                    )
                  ),
                  g.status !== 'revoked'
                    ? createButton({
                        label: 'Revoke access',
                        variant: 'danger',
                        focusId: `access:revoke:${g.id}`,
                        onClick: async () => {
                          await apiJson(`/api/doctor-grants/${encodeURIComponent(g.id)}`, { method: 'DELETE' });
                          await refreshAll();
                          setStatus(`Access revoked for ${g.doctorEmail}.`);
                        }
                      })
                    : null
                )
              )
            )
          : el('p', { className: 'fp-help-text' }, 'No doctors authorized yet.')
      )
    );
  }

  function renderBody() {
    bodyHost.replaceChildren();
    const head = host.querySelector('[data-region="access-db-badge"]');
    if (head) {
      head.replaceChildren();
      const badge = renderDbBadge();
      if (badge) head.appendChild(badge);
    }
    if (state.loading) {
      bodyHost.appendChild(el('p', { className: 'fp-help-text' }, 'Checking database & authentication status...'));
      return;
    }
    if (!state.session?.authenticated) {
      bodyHost.appendChild(renderAuthForm());
      return;
    }
    bodyHost.appendChild(renderAuthenticatedCaregiver());
  }

  host.append(
    el(
      'div',
      { className: 'fp-section-head' },
      el(
        'div',
        { className: 'fp-clip-header' },
        el('h2', { id: 'fp-cg-access-h', className: 'fp-section-title' }, createIcon('settings', 22), 'Database sync & Doctor access'),
        el('div', { dataset: { region: 'access-db-badge' } })
      ),
      el('p', { className: 'fp-help-text' }, 'Sync patient history & medications to MongoDB and manage per-doctor invitations.')
    ),
    statusBannerHost,
    bodyHost
  );

  void refreshAll();
  return host;
}
