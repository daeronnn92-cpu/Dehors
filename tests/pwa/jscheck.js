// Vérifie la syntaxe du script principal d'une page (le dernier <script> avant </body>)
const fs=require('fs');const h=fs.readFileSync(process.argv[2],'utf8');
const i=h.lastIndexOf('<script>'),j=h.indexOf('</script>',i);const js=h.slice(i+8,j);
fs.writeFileSync(process.argv[2]+'.js',js);
try{new Function(js);console.log('syntaxe JS ok',js.length)}catch(e){console.log('ERREUR',e.message);process.exit(1)}
