import {build} from 'vite'
import fs from 'node:fs'
let r=await build({publicDir:false,build:{write:false,rollupOptions:{input:'square.html'},modulePreload:false}})
const chunks=r.output.filter(o=>o.type==='chunk')
console.log(chunks.map(o=>o.fileName))
let html=r.output.find(o=>o.fileName==='square.html').source
const js=chunks.find(o=>o.isEntry).code.replaceAll('</script','<\\/script')
fs.writeFileSync('../../../Market-Square.html',html.replace(/<script type="module"[^>]*><\/script>/,()=>'<script type="module">'+js+'</script>'))
