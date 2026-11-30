import { el, hasAction, createButton, createIcon } from './components.mjs';

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function cloneItems(items) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    id: item.id || makeId('person'),
    name: item.name || '',
    nickname: item.nickname || '',
    relation: item.relation || '',
    photo: item.photo || ''
  }));
}

/**
 * Builds the "Who's This?" setup UI for managing family/friend photos,
 * names, optional nicknames, and replace/remove actions.
 */
export function buildWhosThisSection({ cgState, getView, getStringsNow, getDispatch }) {
  const strings = getStringsNow();
  const view = getView();
  const wtStrings = strings.caregiver.whosThis;
  const controllerList = Array.isArray(view?.data?.whosThis)
    ? view.data.whosThis
    : Array.isArray(view?.data?.people)
      ? view.data.people
      : null;
  const hasControllerData = Array.isArray(controllerList);

  if (!Array.isArray(cgState.draftWhosThis) || cgState.draftWhosThis.length === 0) {
    cgState.draftWhosThis = cloneItems(controllerList);
  }
  if (!cgState.whosThisDraftItem) {
    cgState.whosThisDraftItem = {
      id: null,
      name: '',
      nickname: '',
      relation: '',
      photo: ''
    };
  }

  let formError = '';
  const formErrorHost = el('div', { dataset: { region: 'wt-error' } });
  const previewHost = el('div', { dataset: { region: 'wt-photo-preview' } });
  const rosterHost = el('div', { dataset: { region: 'wt-roster' } });
  const sampleHost = el('div', { dataset: { region: 'wt-samples' } });

  const fileInput = el('input', {
    id: 'fp-wt-photo-file',
    type: 'file',
    accept: 'image/*',
    className: 'fp-input',
    onChange: (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (typeof FileReader === 'function') {
        const reader = new FileReader();
        reader.onload = () => {
          cgState.whosThisDraftItem.photo = String(reader.result || '');
          formError = '';
          refreshError();
          refreshPreview();
        };
        reader.readAsDataURL(file);
      } else if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        cgState.whosThisDraftItem.photo = URL.createObjectURL(file);
        formError = '';
        refreshError();
        refreshPreview();
      }
    }
  });

  const nameInput = el('input', {
    id: 'fp-wt-name',
    type: 'text',
    className: 'fp-input',
    value: cgState.whosThisDraftItem.name,
    placeholder: wtStrings.namePlaceholder,
    onInput: (e) => {
      cgState.whosThisDraftItem.name = e.target.value;
      nameInput.classList.remove('fp-input--error');
      nameInput.removeAttribute('aria-invalid');
      formError = '';
      refreshError();
    }
  });

  const nicknameInput = el('input', {
    id: 'fp-wt-nickname',
    type: 'text',
    className: 'fp-input',
    value: cgState.whosThisDraftItem.nickname,
    placeholder: wtStrings.nicknamePlaceholder,
    onInput: (e) => {
      cgState.whosThisDraftItem.nickname = e.target.value;
    }
  });

  const relationInput = el('input', {
    id: 'fp-wt-relation',
    type: 'text',
    className: 'fp-input',
    value: cgState.whosThisDraftItem.relation,
    placeholder: wtStrings.relationPlaceholder,
    onInput: (e) => {
      cgState.whosThisDraftItem.relation = e.target.value;
    }
  });

  const saveBtn = createButton({
    label: wtStrings.saveItemLabel,
    icon: 'check',
    variant: 'primary',
    focusId: 'whos-this:save',
    onClick: () => saveDraftItem()
  });

  const cancelEditBtn = createButton({
    label: wtStrings.cancelEditLabel,
    variant: 'subtle',
    focusId: 'whos-this:cancel',
    onClick: () => {
      resetDraftForm();
    }
  });

  function refreshError() {
    formErrorHost.replaceChildren();
    if (formError) {
      formErrorHost.appendChild(el('p', { className: 'fp-field-error', role: 'alert' }, formError));
    }
  }

  function refreshPreview() {
    previewHost.replaceChildren();
    const photo = cgState.whosThisDraftItem.photo;
    if (!photo) {
      previewHost.appendChild(
        el(
          'div',
          { className: 'fp-photo-preview-box' },
          el('span', { className: 'fp-help-text', style: 'text-align:center;' }, 'No photo chosen yet')
        )
      );
      return;
    }
    const img = el('img', {
      className: 'fp-photo-preview-img',
      src: photo,
      alt: cgState.whosThisDraftItem.name
        ? `Preview photo of ${cgState.whosThisDraftItem.name}`
        : 'Selected person preview'
    });
    const box = el('div', { className: 'fp-photo-preview-box' }, img);
    img.addEventListener('error', () => {
      box.replaceChildren(
        el('span', { className: 'fp-help-text', style: 'text-align:center;' }, 'Photo could not load')
      );
    });
    previewHost.appendChild(box);
  }

  function refreshSamples() {
    sampleHost.replaceChildren();
    const samples = Array.isArray(getView()?.data?.samplePortraits)
      ? getView().data.samplePortraits
      : [];
    if (samples.length === 0) return;

    sampleHost.appendChild(
      el(
        'div',
        { className: 'fp-field' },
        el('span', { className: 'fp-label' }, getStringsNow().caregiver.whosThis.samplePhotosLabel),
        el(
          'div',
          { className: 'fp-sample-photos' },
          samples.map((sample) =>
            el(
              'button',
              {
                type: 'button',
                className: 'fp-sample-photo-btn',
                'aria-pressed': cgState.whosThisDraftItem.photo === sample.photo ? 'true' : 'false',
                onClick: () => {
                  cgState.whosThisDraftItem.photo = sample.photo;
                  if (!cgState.whosThisDraftItem.name.trim() && sample.label) {
                    cgState.whosThisDraftItem.name = sample.label;
                    nameInput.value = sample.label;
                  }
                  formError = '';
                  refreshError();
                  refreshPreview();
                  refreshSamples();
                }
              },
              sample.photo
                ? el('img', { className: 'fp-sample-thumb', src: sample.photo, alt: '' })
                : null,
              el('span', {}, sample.label || 'Sample')
            )
          )
        )
      )
    );
  }

  function syncFormFromDraft() {
    nameInput.value = cgState.whosThisDraftItem.name;
    nicknameInput.value = cgState.whosThisDraftItem.nickname;
    relationInput.value = cgState.whosThisDraftItem.relation;
    const isEditing = Boolean(cgState.whosThisDraftItem.id);
    const labelSpan = saveBtn.querySelector('span');
    const nextLabel = isEditing
      ? getStringsNow().caregiver.whosThis.updateItemLabel
      : getStringsNow().caregiver.whosThis.saveItemLabel;
    if (labelSpan) labelSpan.textContent = nextLabel;
    else saveBtn.textContent = nextLabel;
    cancelEditBtn.hidden = !isEditing;
    refreshPreview();
    refreshSamples();
  }

  function resetDraftForm() {
    cgState.whosThisDraftItem = { id: null, name: '', nickname: '', relation: '', photo: '' };
    fileInput.value = '';
    formError = '';
    nameInput.classList.remove('fp-input--error');
    nameInput.removeAttribute('aria-invalid');
    refreshError();
    syncFormFromDraft();
  }

  function saveDraftItem() {
    const curStrings = getStringsNow().caregiver.whosThis;
    const name = cgState.whosThisDraftItem.name.trim();
    const photo = cgState.whosThisDraftItem.photo;
    if (!name || !photo) {
      formError = curStrings.missingPhotoOrName;
      refreshError();
      if (!name) {
        nameInput.classList.add('fp-input--error');
        nameInput.setAttribute('aria-invalid', 'true');
        nameInput.focus();
      } else {
        fileInput.focus();
      }
      return;
    }

    const item = {
      id: cgState.whosThisDraftItem.id || makeId('person'),
      name,
      nickname: cgState.whosThisDraftItem.nickname.trim(),
      relation: cgState.whosThisDraftItem.relation.trim(),
      photo
    };

    const idx = cgState.draftWhosThis.findIndex((p) => p.id === item.id);
    if (idx >= 0) {
      cgState.draftWhosThis[idx] = item;
    } else {
      cgState.draftWhosThis.push(item);
    }

    if (hasAction(getView(), 'SAVE_WHOS_THIS_ITEM')) {
      getDispatch()({ type: 'SAVE_WHOS_THIS_ITEM', payload: { item } });
    } else if (hasAction(getView(), 'SAVE_PERSON')) {
      getDispatch()({ type: 'SAVE_PERSON', payload: item });
    }

    resetDraftForm();
    refreshRoster();
  }

  function refreshRoster() {
    const curStrings = getStringsNow().caregiver.whosThis;
    const items = cgState.draftWhosThis;
    if (items.length === 0) {
      rosterHost.replaceChildren(
        el('p', { className: 'fp-help-text' }, curStrings.emptyRoster)
      );
      return;
    }

    rosterHost.replaceChildren(
      el(
        'div',
        { className: 'fp-people-list' },
        items.map((person) => {
          const replacePicker = el('input', {
            type: 'file',
            accept: 'image/*',
            className: 'fp-sr-only',
            tabindex: '-1',
            onChange: (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const applyPhoto = (url) => {
                person.photo = url;
                if (hasAction(getView(), 'SAVE_WHOS_THIS_ITEM')) {
                  getDispatch()({ type: 'SAVE_WHOS_THIS_ITEM', payload: { item: { ...person } } });
                } else if (hasAction(getView(), 'SAVE_PERSON')) {
                  getDispatch()({ type: 'SAVE_PERSON', payload: { ...person } });
                }
                refreshRoster();
              };
              if (typeof FileReader === 'function') {
                const reader = new FileReader();
                reader.onload = () => applyPhoto(String(reader.result || ''));
                reader.readAsDataURL(file);
              } else if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
                applyPhoto(URL.createObjectURL(file));
              }
            }
          });

          const avatar = person.photo
            ? el('img', {
                className: 'fp-person-avatar',
                src: person.photo,
                alt: person.name
              })
            : el('div', { className: 'fp-person-avatar' });

          return el(
            'div',
            { className: 'fp-person-card' },
            avatar,
            el(
              'div',
              { className: 'fp-person-info' },
              el(
                'strong',
                {},
                person.nickname ? `${person.name} (“${person.nickname}”)` : person.name
              ),
              person.relation ? el('span', { className: 'fp-help-text' }, person.relation) : null
            ),
            el(
              'div',
              { className: 'fp-actions-row' },
              replacePicker,
              createButton({
                label: curStrings.replacePhotoLabel,
                variant: 'subtle',
                focusId: `whos-this:replace:${person.id}`,
                onClick: () => replacePicker.click()
              }),
              createButton({
                label: curStrings.editItemLabel,
                variant: 'subtle',
                focusId: `whos-this:edit:${person.id}`,
                onClick: () => {
                  cgState.whosThisDraftItem = { ...person };
                  syncFormFromDraft();
                  nameInput.focus();
                }
              }),
              createButton({
                label: curStrings.removeItemLabel,
                variant: 'stop',
                focusId: `whos-this:remove:${person.id}`,
                onClick: () => {
                  cgState.draftWhosThis = cgState.draftWhosThis.filter((p) => p.id !== person.id);
                  if (cgState.whosThisDraftItem.id === person.id) {
                    resetDraftForm();
                  }
                  if (hasAction(getView(), 'DELETE_WHOS_THIS_ITEM')) {
                    getDispatch()({
                      type: 'DELETE_WHOS_THIS_ITEM',
                      payload: { itemId: person.id }
                    });
                  } else if (hasAction(getView(), 'REMOVE_PERSON')) {
                    getDispatch()({ type: 'REMOVE_PERSON', payload: { id: person.id } });
                  }
                  refreshRoster();
                }
              })
            )
          );
        })
      )
    );
  }

  const openFamilyHost = el('div', { dataset: { region: 'wt-open-family' } });
  function refreshOpenFamilyBtn() {
    openFamilyHost.replaceChildren();
    if (hasAction(getView(), 'OPEN_FAMILY')) {
      openFamilyHost.appendChild(
        createButton({
          label: 'Open family photo manager',
          variant: 'subtle',
          focusId: 'caregiver:open-family',
          onClick: () => getDispatch()({ type: 'OPEN_FAMILY' })
        })
      );
    }
  }

  cancelEditBtn.hidden = !cgState.whosThisDraftItem.id;
  refreshPreview();
  refreshSamples();
  refreshRoster();
  refreshOpenFamilyBtn();

  const section = el(
    'section',
    { className: 'fp-section', 'aria-labelledby': 'fp-cg-wt-h' },
    el(
      'div',
      { className: 'fp-section-head' },
      el(
        'div',
        { className: 'fp-clip-header' },
        el('h2', { id: 'fp-cg-wt-h', className: 'fp-section-title' }, createIcon('speaker', 22), wtStrings.heading),
        !hasControllerData
          ? el('span', { className: 'fp-badge-preview' }, wtStrings.previewBadge)
          : null
      ),
      el('p', { className: 'fp-help-text' }, wtStrings.help)
    ),
    openFamilyHost,
    el(
      'div',
      { className: 'fp-round-editor' },
      el('h3', { className: 'fp-round-title' }, wtStrings.addHeading),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-wt-photo-file' }, wtStrings.photoLabel),
        fileInput
      ),
      sampleHost,
      previewHost,
      el(
        'div',
        { className: 'fp-form-grid' },
        el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: 'fp-wt-name' }, wtStrings.nameLabel),
          nameInput
        ),
        el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: 'fp-wt-nickname' }, wtStrings.nicknameLabel),
          nicknameInput
        )
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-wt-relation' }, wtStrings.relationLabel),
        relationInput
      ),
      formErrorHost,
      el('div', { className: 'fp-actions-row' }, saveBtn, cancelEditBtn)
    ),
    rosterHost
  );

  section.syncFromView = (nextView) => {
    const nextList = Array.isArray(nextView?.data?.whosThis)
      ? nextView.data.whosThis
      : Array.isArray(nextView?.data?.people)
        ? nextView.data.people
        : null;
    if (Array.isArray(nextList)) {
      cgState.draftWhosThis = cloneItems(nextList);
      refreshRoster();
    }
    refreshSamples();
    refreshOpenFamilyBtn();
  };

  return section;
}
