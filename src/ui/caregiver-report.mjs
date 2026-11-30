import { el, hasAction, createButton, createIcon } from './components.mjs';

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function summarizeFromSessions(summaries) {
  if (!Array.isArray(summaries) || summaries.length === 0) {
    return {
      trend: [],
      counts: { independent: 0, assisted: 0, skipped: 0, stopped: 0, selfReported: 0 },
      activities: []
    };
  }
  const byDate = new Map();
  const counts = { independent: 0, assisted: 0, skipped: 0, stopped: 0, selfReported: 0 };
  const activities = [];

  for (const s of summaries) {
    const date = s.localDate || 'Unknown';
    if (!byDate.has(date)) {
      byDate.set(date, { date, independent: 0, assisted: 0, skipped: 0, stopped: 0 });
    }
    const bucket = byDate.get(date);
    const steps = Array.isArray(s.steps) ? s.steps : [];
    const isStopped = s.outcome === 'stopped' || s.result === 'stopped' || steps.includes('stopped');
    const isSkipped =
      !isStopped &&
      (s.result === 'skipped' ||
        steps.includes('skipped') ||
        (s.outcome === 'finished' && Number(s.attemptedRounds || 0) === 0 && !s.selfReported));
    const isAssisted =
      !isStopped &&
      !isSkipped &&
      (s.result === 'assisted' || steps.includes('assisted') || Number(s.hintsRequested || 0) > 0);

    if (isStopped) {
      counts.stopped += 1;
      bucket.stopped += 1;
    } else if (isSkipped) {
      counts.skipped += 1;
      bucket.skipped += 1;
    } else if (isAssisted) {
      counts.assisted += 1;
      bucket.assisted += 1;
    } else {
      counts.independent += 1;
      bucket.independent += 1;
    }

    if (s.selfReported) counts.selfReported += 1;

    activities.push({
      id: s.id,
      localDate: date,
      routineTitle: s.routineTitle || 'Activity',
      gameId: s.gameId || null,
      attemptedRounds: Number(s.attemptedRounds || 0),
      hintsRequested: Number(s.hintsRequested || 0),
      outcome: s.outcome || 'finished',
      result: s.result || (isStopped ? 'stopped' : isSkipped ? 'skipped' : isAssisted ? 'assisted' : 'independent'),
      selfReported: Boolean(s.selfReported),
      steps
    });
  }

  const trend = [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return { trend, counts, activities };
}

function shiftDays(isoDate, daysDelta) {
  const base = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setDate(base.getDate() + daysDelta);
  return base.toISOString().slice(0, 10);
}

function formatActivityDetail(a) {
  const parts = [];
  if (a.selfReported) {
    const doneSteps = a.steps?.filter((x) => x === 'independent' || x === 'assisted').length || (a.result === 'independent' || a.result === 'assisted' ? 1 : 0);
    parts.push(`Self-reported task (${doneSteps} completed)`);
  } else {
    parts.push(`${a.attemptedRounds} round(s)`);
  }
  if (a.hintsRequested > 0 || a.result === 'assisted') {
    parts.push(`Assistance used (${a.hintsRequested || 1})`);
  }
  if (a.result === 'skipped') {
    parts.push('Skipped');
  } else if (a.outcome === 'stopped' || a.result === 'stopped') {
    parts.push('Stopped early');
  } else if (!a.hintsRequested && a.result === 'independent') {
    parts.push('Independent');
  }
  return parts.join(' · ');
}

/**
 * Builds the local caregiver-authorized Doctor Report tab connected to saved
 * activity results and persisted clinician-authored follow-up notes.
 */
export function buildDoctorReportSection({ cgState, getView, getStringsNow, getDispatch }) {
  const strings = getStringsNow();
  const rStrings = strings.caregiver.report;
  const view = getView();

  const initialReport = view?.data?.doctorReport;
  const todayIso =
    initialReport?.endDate ||
    view?.data?.summaries?.[0]?.localDate ||
    new Date().toISOString().slice(0, 10);

  if (!cgState.draftReport) {
    cgState.draftReport = {
      range: initialReport?.range || '14d',
      startDate: initialReport?.startDate || shiftDays(todayIso, -13),
      endDate: initialReport?.endDate || todayIso,
      localNotes: initialReport?.isPreview && Array.isArray(initialReport?.observations)
        ? initialReport.observations.map((o) => ({ ...o }))
        : [],
      noteDraft: {
        date: todayIso,
        category: 'Hospital follow-up',
        authorName: '',
        text: ''
      },
      statusNotice: ''
    };
  }

  const rangeSelect = el(
    'select',
    {
      id: 'fp-rep-range',
      className: 'fp-select',
      onChange: (e) => {
        const range = e.target.value;
        cgState.draftReport.range = range;
        const days = range === '7d' ? -6 : range === '30d' ? -29 : -13;
        const anchor = cgState.draftReport.endDate || todayIso;
        cgState.draftReport.startDate = shiftDays(anchor, days);
        startInput.value = cgState.draftReport.startDate;
        if (hasAction(getView(), 'SET_REPORT_RANGE')) {
          getDispatch()({
            type: 'SET_REPORT_RANGE',
            payload: {
              range,
              startDate: cgState.draftReport.startDate,
              endDate: cgState.draftReport.endDate
            }
          });
        }
        refreshReportBody();
      }
    },
    el('option', { value: '7d', selected: cgState.draftReport.range === '7d' }, rStrings.range7d),
    el('option', { value: '14d', selected: cgState.draftReport.range === '14d' }, rStrings.range14d),
    el('option', { value: '30d', selected: cgState.draftReport.range === '30d' }, rStrings.range30d)
  );

  const startInput = el('input', {
    id: 'fp-rep-start',
    type: 'date',
    className: 'fp-input',
    value: cgState.draftReport.startDate,
    onInput: (e) => {
      cgState.draftReport.startDate = e.target.value;
      refreshReportBody();
    }
  });

  const endInput = el('input', {
    id: 'fp-rep-end',
    type: 'date',
    className: 'fp-input',
    value: cgState.draftReport.endDate,
    onInput: (e) => {
      cgState.draftReport.endDate = e.target.value;
      refreshReportBody();
    }
  });

  const clinicianErrNode = el('p', { id: 'fp-rep-clinician-err', className: 'fp-field-error' });
  const clinicianInput = el('input', {
    id: 'fp-rep-clinician',
    type: 'text',
    className: 'fp-input',
    value: cgState.draftReport.noteDraft.authorName,
    placeholder: rStrings.clinicianNamePlaceholder,
    onInput: (e) => {
      cgState.draftReport.noteDraft.authorName = e.target.value;
      clinicianInput.classList.remove('fp-input--error');
      clinicianInput.removeAttribute('aria-invalid');
      clinicianErrNode.textContent = '';
    }
  });

  const noteDateInput = el('input', {
    id: 'fp-rep-note-date',
    type: 'date',
    className: 'fp-input',
    value: cgState.draftReport.noteDraft.date,
    onInput: (e) => {
      cgState.draftReport.noteDraft.date = e.target.value;
    }
  });

  const noteCategorySelect = el(
    'select',
    {
      id: 'fp-rep-note-cat',
      className: 'fp-select',
      onChange: (e) => {
        cgState.draftReport.noteDraft.category = e.target.value;
      }
    },
    ['Hospital follow-up', 'Clinician follow-up', 'Support & communication'].map((topic) =>
      el(
        'option',
        { value: topic, selected: topic === cgState.draftReport.noteDraft.category },
        topic
      )
    )
  );

  const noteErrorNode = el('p', { id: 'fp-rep-note-err', className: 'fp-field-error' });
  const noteTextarea = el('textarea', {
    id: 'fp-rep-note-text',
    className: 'fp-textarea',
    value: cgState.draftReport.noteDraft.text,
    placeholder: rStrings.notePlaceholder,
    onInput: (e) => {
      cgState.draftReport.noteDraft.text = e.target.value;
      noteTextarea.classList.remove('fp-textarea--error');
      noteTextarea.removeAttribute('aria-invalid');
      noteErrorNode.textContent = '';
    }
  });

  const noteStatusHost = el('div', { dataset: { region: 'report-note-status' } });
  const reportBodyHost = el('div', {
    style: 'display:flex;flex-direction:column;gap:16px;',
    dataset: { region: 'report-body' }
  });
  const badgeHost = el('div', { dataset: { region: 'report-badge' } });

  function refreshBadge() {
    const curView = getView();
    const curStrings = getStringsNow().caregiver.report;
    const isPreview = Boolean(!curView?.data?.doctorReport || curView?.data?.doctorReport?.isPreview);
    badgeHost.replaceChildren(
      el(
        'span',
        { className: isPreview ? 'fp-badge-preview' : 'fp-progress-pill' },
        isPreview ? curStrings.previewBadge : curStrings.savedBadge
      )
    );
  }

  function refreshReportBody() {
    const curView = getView();
    const curStrings = getStringsNow().caregiver.report;
    const controllerReport = curView?.data?.doctorReport;
    const derived = summarizeFromSessions(curView?.data?.summaries);

    const rawTrend = Array.isArray(controllerReport?.trend)
      ? controllerReport.trend
      : derived.trend;
    const rawActivities = Array.isArray(controllerReport?.activities)
      ? controllerReport.activities
      : derived.activities;

    const start = cgState.draftReport.startDate;
    const end = cgState.draftReport.endDate;
    const inRange = (d) => {
      if (!d || d === 'Unknown') return true;
      if (start && d < start) return false;
      if (end && d > end) return false;
      return true;
    };

    const filteredTrend = rawTrend.filter((row) => inRange(row.date));
    const filteredActivities = rawActivities.filter((a) => inRange(a.localDate));

    const counts = filteredActivities.length > 0
      ? filteredActivities.reduce(
          (acc, a) => {
            if (a.result === 'stopped' || a.outcome === 'stopped') acc.stopped += 1;
            else if (a.result === 'skipped') acc.skipped += 1;
            else if (a.result === 'assisted' || a.hintsRequested > 0) acc.assisted += 1;
            else acc.independent += 1;
            if (a.selfReported) acc.selfReported += 1;
            return acc;
          },
          { independent: 0, assisted: 0, skipped: 0, stopped: 0, selfReported: 0 }
        )
      : filteredTrend.length > 0
        ? filteredTrend.reduce(
            (acc, row) => ({
              independent: acc.independent + Number(row.independent || 0),
              assisted: acc.assisted + Number(row.assisted || 0),
              skipped: acc.skipped + Number(row.skipped || 0),
              stopped: acc.stopped + Number(row.stopped || 0),
              selfReported: acc.selfReported
            }),
            { independent: 0, assisted: 0, skipped: 0, stopped: 0, selfReported: controllerReport?.counts?.selfReported || 0 }
          )
        : controllerReport?.counts || derived.counts;

    const maxTotal = Math.max(
      1,
      ...filteredTrend.map(
        (r) =>
          Number(r.independent || 0) +
          Number(r.assisted || 0) +
          Number(r.skipped || 0) +
          Number(r.stopped || 0)
      )
    );

    const controllerObs = Array.isArray(controllerReport?.observations)
      ? controllerReport.observations
      : [];
    const observations = [
      ...controllerObs,
      ...cgState.draftReport.localNotes.filter((n) => !controllerObs.some((c) => c.id === n.id))
    ].filter((obs) => inRange(obs.date));

    const trendSection = el(
      'div',
      { className: 'fp-round-editor' },
      el('h3', { className: 'fp-round-title' }, curStrings.trendHeading),
      el(
        'div',
        { className: 'fp-legend' },
        el(
          'span',
          { className: 'fp-legend-item' },
          el('span', { className: 'fp-legend-swatch', style: 'background:var(--fp-primary);', 'aria-hidden': 'true' }),
          curStrings.independentLabel
        ),
        el(
          'span',
          { className: 'fp-legend-item' },
          el('span', { className: 'fp-legend-swatch', style: 'background:var(--fp-accent-border);', 'aria-hidden': 'true' }),
          curStrings.assistedLabel
        )
      ),
      filteredTrend.length === 0
        ? el('p', { className: 'fp-help-text' }, 'No saved activity results in this date range yet.')
        : el(
            'div',
            { className: 'fp-trend-list' },
            filteredTrend.map((row) => {
              const indep = Number(row.independent || 0);
              const assist = Number(row.assisted || 0);
              const skipped = Number(row.skipped || 0);
              const stopped = Number(row.stopped || 0);
              const indepPct = Math.round((indep / maxTotal) * 100);
              const assistPct = Math.round((assist / maxTotal) * 100);
              return el(
                'div',
                { className: 'fp-trend-row' },
                el('span', { className: 'fp-help-text', style: 'font-weight:700;' }, row.date),
                el(
                  'div',
                  {
                    className: 'fp-trend-track',
                    role: 'img',
                    'aria-label': `${row.date}: ${indep} independent, ${assist} assisted, ${skipped} skipped, ${stopped} stopped early`
                  },
                  indep > 0 ? el('div', { className: 'fp-trend-bar-indep', style: `width:${indepPct}%` }) : null,
                  assist > 0 ? el('div', { className: 'fp-trend-bar-assist', style: `width:${assistPct}%` }) : null
                ),
                el(
                  'span',
                  { className: 'fp-help-text' },
                  `${indep} indep · ${assist} assist${skipped ? ` · ${skipped} skip` : ''}${stopped ? ` · ${stopped} stop` : ''}`
                )
              );
            })
          )
    );

    const completionsSection = el(
      'div',
      { className: 'fp-round-editor' },
      el('h3', { className: 'fp-round-title' }, curStrings.completionsHeading),
      el(
        'div',
        { className: 'fp-stat-grid' },
        el(
          'div',
          { className: 'fp-stat-card' },
          el('span', { className: 'fp-stat-label' }, curStrings.independentLabel),
          el('span', { className: 'fp-stat-value' }, String(counts.independent || 0))
        ),
        el(
          'div',
          { className: 'fp-stat-card' },
          el('span', { className: 'fp-stat-label' }, curStrings.assistedLabel),
          el('span', { className: 'fp-stat-value' }, String(counts.assisted || 0))
        ),
        el(
          'div',
          { className: 'fp-stat-card' },
          el('span', { className: 'fp-stat-label' }, `${curStrings.skippedLabel} / ${curStrings.stoppedLabel}`),
          el('span', { className: 'fp-stat-value' }, `${counts.skipped || 0} / ${counts.stopped || 0}`)
        ),
        el(
          'div',
          { className: 'fp-stat-card' },
          el('span', { className: 'fp-stat-label' }, curStrings.selfReportedLabel),
          el('span', { className: 'fp-stat-value' }, String(counts.selfReported || 0))
        )
      )
    );

    const activityResultsSection = el(
      'div',
      { className: 'fp-round-editor' },
      el('h3', { className: 'fp-round-title' }, curStrings.activityResultsHeading),
      filteredActivities.length === 0
        ? el('p', { className: 'fp-help-text' }, 'No saved sessions in this date range.')
        : el(
            'dl',
            { className: 'fp-summary-list' },
            filteredActivities.map((act) =>
              el(
                'div',
                { className: 'fp-summary-item' },
                el('dt', {}, `${act.localDate} — ${act.routineTitle}`),
                el('dd', {}, formatActivityDetail(act))
              )
            )
          )
    );

    const observationsSection = el(
      'div',
      { className: 'fp-round-editor' },
      el('h3', { className: 'fp-round-title' }, curStrings.observationsHeading),
      observations.length === 0
        ? el('p', { className: 'fp-help-text' }, 'No clinician-authored follow-up notes saved for this range yet.')
        : el(
            'div',
            { style: 'display:flex;flex-direction:column;gap:10px;' },
            observations.map((obs) =>
              el(
                'article',
                { className: 'fp-observation-card' },
                el(
                  'div',
                  { className: 'fp-clip-header' },
                  el(
                    'strong',
                    {},
                    obs.authorName ? `${obs.category} · ${obs.authorName}` : obs.category || 'Clinician follow-up'
                  ),
                  el('span', { className: 'fp-help-text' }, obs.date || '')
                ),
                obs.clinicianAuthored
                  ? el('span', { className: 'fp-help-text', style: 'font-weight:700;' }, 'Clinician-authored follow-up')
                  : null,
                el('p', { className: 'fp-caption-text' }, obs.text || '')
              )
            )
          )
    );

    reportBodyHost.replaceChildren(
      trendSection,
      completionsSection,
      activityResultsSection,
      observationsSection
    );
  }

  function refreshNoteStatus() {
    noteStatusHost.replaceChildren();
    if (cgState.draftReport.statusNotice) {
      noteStatusHost.appendChild(
        el(
          'div',
          { className: 'fp-notice-banner', role: 'status', 'aria-live': 'polite' },
          cgState.draftReport.statusNotice
        )
      );
    }
  }

  const saveNoteBtn = createButton({
    label: rStrings.saveNoteLabel,
    icon: 'check',
    variant: 'primary',
    focusId: 'report:save-note',
    onClick: () => {
      const authorName = cgState.draftReport.noteDraft.authorName.trim();
      const text = cgState.draftReport.noteDraft.text.trim();
      if (!authorName) {
        clinicianInput.classList.add('fp-input--error');
        clinicianInput.setAttribute('aria-invalid', 'true');
        clinicianInput.setAttribute('aria-describedby', 'fp-rep-clinician-err');
        clinicianErrNode.textContent = 'Enter the clinician name (hospital follow-up must be clinician-authored).';
        clinicianInput.focus();
        return;
      }
      if (!text) {
        noteTextarea.classList.add('fp-textarea--error');
        noteTextarea.setAttribute('aria-invalid', 'true');
        noteTextarea.setAttribute('aria-describedby', 'fp-rep-note-err');
        noteErrorNode.textContent = 'Please write a short follow-up note.';
        noteTextarea.focus();
        return;
      }

      const note = {
        id: makeId('obs'),
        date: cgState.draftReport.noteDraft.date || todayIso,
        category: cgState.draftReport.noteDraft.category || 'Hospital follow-up',
        authorName,
        clinicianAuthored: true,
        text
      };

      if (hasAction(getView(), 'SAVE_FOLLOWUP_NOTE')) {
        cgState.draftReport.noteDraft.text = '';
        noteTextarea.value = '';
        cgState.draftReport.statusNotice = 'Clinician follow-up note saved on this device.';
        getDispatch()({ type: 'SAVE_FOLLOWUP_NOTE', payload: { note } });
      } else {
        cgState.draftReport.localNotes.unshift(note);
        cgState.draftReport.noteDraft.text = '';
        noteTextarea.value = '';
        cgState.draftReport.statusNotice = getStringsNow().caregiver.report.noteSavedPreview;
      }
      refreshNoteStatus();
      refreshReportBody();
    }
  });

  refreshBadge();
  refreshReportBody();
  refreshNoteStatus();

  const section = el(
    'section',
    { className: 'fp-section fp-report-panel', 'aria-labelledby': 'fp-cg-rep-h' },
    el(
      'div',
      { className: 'fp-section-head' },
      el(
        'div',
        { className: 'fp-clip-header' },
        el('h2', { id: 'fp-cg-rep-h', className: 'fp-section-title' }, createIcon('check', 22), rStrings.heading),
        badgeHost
      ),
      el('button', {type:'button',className:'fp-btn fp-btn--subtle',onClick:() => window.print()}, 'Print or save PDF'),
      el('p', { className: 'fp-disclaimer-box' }, rStrings.disclaimer),
      el('p', { className: 'fp-help-text' }, rStrings.caregiverAuthNote)
    ),
    el(
      'div',
      { className: 'fp-form-grid' },
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-rep-range' }, rStrings.rangeLabel),
        rangeSelect
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-rep-start' }, rStrings.startDateLabel),
        startInput
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-rep-end' }, rStrings.endDateLabel),
        endInput
      )
    ),
    reportBodyHost,
    el(
      'div',
      { className: 'fp-round-editor report-note-editor' },
      el('h3', { className: 'fp-round-title' }, rStrings.followUpHeading),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-rep-clinician' }, rStrings.clinicianNameLabel),
        clinicianInput,
        clinicianErrNode
      ),
      el(
        'div',
        { className: 'fp-form-grid' },
        el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: 'fp-rep-note-date' }, rStrings.noteDateLabel),
          noteDateInput
        ),
        el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: 'fp-rep-note-cat' }, rStrings.noteCategoryLabel),
          noteCategorySelect
        )
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-rep-note-text' }, rStrings.noteTextLabel),
        noteTextarea,
        noteErrorNode
      ),
      noteStatusHost,
      el('div', { className: 'fp-actions-row' }, saveNoteBtn)
    )
  );

  section.syncFromView = () => {
    refreshBadge();
    refreshReportBody();
  };

  return section;
}
