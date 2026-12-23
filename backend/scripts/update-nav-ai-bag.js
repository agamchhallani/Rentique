const fs = require('fs');
const path = require('path');

const dir = path.resolve(__dirname, '../../frontend/html');
const files = [];
for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
  if (entry.isDirectory()) {
    for (const f of fs.readdirSync(path.join(dir, entry.name)).filter(n => n.endsWith('.html'))) {
      files.push(path.join(entry.name, f));
    }
  } else if (entry.name.endsWith('.html')) {
    files.push(entry.name);
  }
}

console.log('Processing HTML files in:', dir);

let updatedCount = 0;

files.forEach(f => {
  const filePath = path.join(dir, f);
  let content = fs.readFileSync(filePath, 'utf8');
  let changed = false;

  if (content.includes('<li><a href="basket-builder.html">AI Shopping Bag</a></li>')) {
    content = content.replace(
      '<li><a href="basket-builder.html">AI Shopping Bag</a></li>',
      '<li><a href="basket-builder.html" title="AI Shopping Bag">AI 🛒</a></li>'
    );
    changed = true;
  }

  if (content.includes('<li><a href="basket-builder.html" class="active">AI Shopping Bag</a></li>')) {
    content = content.replace(
      '<li><a href="basket-builder.html" class="active">AI Shopping Bag</a></li>',
      '<li><a href="basket-builder.html" class="active" title="AI Shopping Bag">AI 🛒</a></li>'
    );
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated: ${f}`);
    updatedCount++;
  }
});

console.log(`\nDone! Updated ${updatedCount} files.`);
