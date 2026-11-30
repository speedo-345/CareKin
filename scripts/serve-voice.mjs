import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

const runtime = fileURLToPath(new URL('../../familiar-voice-runtime/',import.meta.url))
process.env.FAMILIAR_XTTS_MODEL ||= join(runtime,'model')
process.env.FAMILIAR_XTTS_PYTHON ||= join(runtime,'venv',process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
if (!existsSync(join(process.env.FAMILIAR_XTTS_MODEL,'model.pth')) || !existsSync(process.env.FAMILIAR_XTTS_PYTHON))
  throw Error('Set FAMILIAR_XTTS_MODEL and FAMILIAR_XTTS_PYTHON to the installed local XTTS runtime.')
process.env.NUMBA_CACHE_DIR ||= join(runtime,'cache','numba')
process.env.MPLCONFIGDIR ||= join(runtime,'cache','matplotlib')
process.env.PORT ||= '8012'
await import('./serve.mjs')
