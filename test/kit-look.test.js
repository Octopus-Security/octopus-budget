'use strict';
// The suite look: every page links the kit head before its own CSS and is data-app="budget", and the app's
// stylesheets and <style> blocks write no colour literals outside drawings (fill/stroke, the scratchpad's pen
// swatches), black overlays and shadows.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const views = path.join(root, 'views');

test('every page includes the kit head before its stylesheet and is data-app="budget"', () => {
  for (const f of fs.readdirSync(views).filter(f => f.endsWith('.ejs')).concat('partials/planner_head.ejs')) {
    const s = fs.readFileSync(path.join(views, f), 'utf8');
    if (!/<html/.test(s)) continue;
    assert.match(s, /<html lang="en" data-app="budget">/, f);
    const k = s.search(/include\('(partials\/)?kit-head'\)/), c = s.search(/asset\('\/theme\.css'\)/);
    assert.ok(k >= 0 && k < c, `${f}: kit head before the app CSS`);
  }
});

test('the kit head boots the theme, then links tokens and accents', () => {
  const ejs = require('ejs');
  const html = ejs.render(fs.readFileSync(path.join(views, 'partials', 'kit-head.ejs'), 'utf8'), { kitCss: p => '/kit' + p, themeBoot: '<script>/*boot*/</script>' });
  const b = html.indexOf('/*boot*/'), t = html.indexOf('/kit/tokens/tokens.css'), a = html.indexOf('/kit/tokens/accents.css');
  assert.ok(b >= 0 && b < t && t < a);
});

// What may keep a literal: drawing colours (fill/stroke, custom properties of the figures and charts), black
// overlays and shadows, and the print block of the public session pages.
function literals(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media print\s*\{[\s\S]*?\n\}/g, '');
  const bad = [];
  for (const m of css.matchAll(/([-a-z_0-9]+)\s*:([^;{}]*)/g)) {
    const [, prop, val] = m;
    if (prop === 'fill' || prop === 'stroke' || prop.startsWith('--')) continue;
    const lits = (val.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) || [])
      .filter(l => !/^rgba?\(\s*0\s*,\s*0\s*,\s*0\b/.test(l) && !/^#000[0-9a-fA-F]?\b/.test(l) );
    if (lits.length) bad.push(`${prop}: ${val.trim()}`);
  }
  return bad;
}

test('the stylesheets keep no colour literals outside drawings, overlays and print', () => {
  for (const f of fs.readdirSync(path.join(root, 'public')).filter(f => f.endsWith('.css'))) {
    assert.deepStrictEqual(literals(fs.readFileSync(path.join(root, 'public', f), 'utf8')), [], f);
  }
});

test('the <style> blocks in the views keep none either', () => {
  for (const f of fs.readdirSync(views).filter(f => f.endsWith('.ejs'))) {
    const s = fs.readFileSync(path.join(views, f), 'utf8');
    for (const m of s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) assert.deepStrictEqual(literals(m[1]), [], f);
  }
});
