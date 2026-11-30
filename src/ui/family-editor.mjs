import {el} from './components.mjs'

async function readPhoto(file) {
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 900 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.84)
  } finally { image.close() }
}

const editors = new WeakMap()
const button = (label, onClick, focusId) => el('button', {type:'button', className:'fp-btn', ...(focusId ? {dataset:{focusId}} : {}), onClick}, label)
const field = (label, control) => el('label', {className:'fp-field'}, label, control)

export function familyEditor(root, view, dispatch) {
  let editor = editors.get(root)
  if (!editor || !root.contains(editor.shell)) {
    const name = el('input', {id:'fp-fe-name', className:'fp-input', required:true, maxlength:80})
    const nickname = el('input', {id:'fp-fe-nickname', className:'fp-input', maxlength:80})
    const file = el('input', {id:'fp-fe-file', type:'file', accept:'image/jpeg,image/png,image/webp', className:'fp-input'})
    const preview = el('img', {alt:'Selected family photo', hidden:true, width:130})
    const notice = el('p', {role:'status', 'aria-live':'polite', className:'fp-help-text'})
    const audioBadge = el('p', {role:'status', 'aria-live':'polite', className:'fp-help-text', hidden:true})
    const list = el('div', {className:'fp-actions-row'})
    const save = el('button', {type:'submit', className:'fp-btn fp-btn--primary', dataset:{focusId:'family:save'}}, 'Save person')
    const title = el('h1', {className:'fp-prompt-heading', tabindex:-1}, 'Family photos')
    const play = button('Play Who’s This?', () => editor.dispatch({type:'PLAY_FAMILY'}), 'action:PLAY_FAMILY')
    let id, photo, revision = 0
    function fill(person) {
      revision++
      id = person?.id
      photo = person?.photo || ''
      name.value = person?.name || ''
      nickname.value = person?.nickname || ''
      name.classList.remove('fp-input--error')
      name.removeAttribute('aria-invalid')
      file.value = ''
      preview.hidden = !photo
      if (photo) preview.src = photo
      else preview.removeAttribute('src')
      save.disabled = false
    }
    name.oninput = () => {
      name.classList.remove('fp-input--error')
      name.removeAttribute('aria-invalid')
    }
    file.onchange = async () => {
      const version = ++revision
      const selected = file.files[0]
      if (!selected) return
      save.disabled = true
      notice.textContent = 'Preparing photo…'
      try {
        const image = await readPhoto(selected)
        if (version !== revision) return
        preview.src = photo = image
        preview.hidden = false
        notice.textContent = 'Photo ready.'
      } catch {
        if (version === revision) notice.textContent = 'Choose a readable JPEG, PNG, or WebP photo.'
      } finally { if (version === revision) save.disabled = false }
    }
    const form = el('form', {className:'fp-card', noValidate:true, onSubmit:e => {
      e.preventDefault()
      if (!name.value.trim()) {
        name.classList.add('fp-input--error')
        name.setAttribute('aria-invalid', 'true')
        notice.textContent = 'Enter a person’s name first.'
        name.focus()
        return
      }
      if (!photo) {
        notice.textContent = 'Choose a photo first.'
        file.focus()
        return
      }
      editor.dispatch({type:'SAVE_PERSON', payload:{id, name:name.value, nickname:nickname.value, photo}})
    }}, field('Name', name), field('Nickname (optional)', nickname), field('Photo', file), preview,
      el('div', {className:'fp-actions-row'}, save, button('New person', () => {fill(); notice.textContent = ''; name.focus()}, 'family:new')))
    const shell = el('section', {className:'fp-shell', dataset:{screen:'familySetup'}},
      el('nav', {className:'fp-actions-row', 'aria-label':'Family setup navigation'}, button('Elder home', () => editor.dispatch({type:'HOME'}), 'action:HOME'),
        button('Caregiver setup', () => editor.dispatch({type:'OPEN_SETUP'}), 'action:OPEN_SETUP')),
      title, el('p', {}, 'Add photos of two people to start. Photos are saved on this device.'),
      el('div', {className:'fp-actions-row'}, button('Read instructions', () => editor.dispatch({type:'REPEAT'}), 'action:REPEAT')),
      audioBadge, form, notice, list, play)
    editor = {shell, notice, audioBadge, play, update(people) {
      if (!people.length) {
        list.replaceChildren(el('p', {className:'fp-help-text'}, 'No family photos saved yet. Add two family members above to unlock Who’s This?.'))
      } else {
        list.replaceChildren(...people.map(p => el('section', {className:'fp-card'},
          el('img', {src:p.photo, alt:p.name || '', width:80}), el('strong', {}, p.name),
          button('Edit ' + p.name, () => {fill(p); name.focus()}, `family:edit:${p.id}`),
          button('Remove ' + p.name, () => editor.dispatch({type:'REMOVE_PERSON',payload:{id:p.id}}), `family:remove:${p.id}`))))
      }
      play.hidden = people.length < 2
    }, fill}
    editors.set(root, editor)
    root.replaceChildren(shell)
    title.focus()
  }
  editor.dispatch = dispatch
  const stateLabels = { speaking: 'Playing instructions aloud…', unavailable: 'Voice playback unavailable — read the instructions above.' }
  const audioLabel = stateLabels[view.audioState] || ''
  editor.audioBadge.hidden = !audioLabel
  editor.audioBadge.textContent = audioLabel
  if (editor.people !== view.data.people) {
    editor.people = view.data.people
    editor.update(editor.people)
    if (view.data.notice === 'Photo saved.' || view.data.notice === 'Person removed.') editor.fill()
  }
  editor.notice.textContent = view.data.notice || ''
}
