// Lance le site, l'agent et le site carrière de test ensemble.
import { spawn } from 'node:child_process'
const jobs = ['web', 'worker', 'testsite'].map(name => spawn('npm', ['run', '-s', name], { stdio: 'inherit', shell: process.platform === 'win32' }))
const stop = () => { jobs.forEach(j => j.kill()); process.exit() }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
jobs.forEach(j => j.on('exit', code => { if (code) stop() }))
