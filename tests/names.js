/* Reads every script of ours the way a browser would and reports names that are declared twice in one function, or used without being
   declared anywhere. One of each has bitten this app: both are silent in a browser until the screen stops moving.
     node --expose-internals tests/names.js */
var fs = require('fs'), path = require('path'), acorn = require('internal/deps/acorn/acorn/dist/acorn'), root = path.join(__dirname, '..');
var KNOWN = 'globalThis window self document module require exports process console Math JSON Object Array String Number Boolean Date RegExp Error Promise Set Map Symbol Proxy Reflect Uint8Array Uint16Array Uint32Array ArrayBuffer DataView TextEncoder TextDecoder Blob File FileReader URL URLSearchParams parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent escape unescape undefined NaN Infinity arguments setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame fetch navigator location history localStorage sessionStorage indexedDB caches clients skipWaiting registration addEventListener removeEventListener dispatchEvent Event CustomEvent Response Request Headers matchMedia getComputedStyle crypto performance Intl CSS btoa atob alert structuredClone __dirname Buffer eval Infinity WeakMap Image Node Element HTMLElement DOMParser CompressionStream DecompressionStream ResizeObserver IntersectionObserver MutationObserver TS claude queueMicrotask AbortController Function TypeError'.split(' ');
var bad = [], n = 0;
function names(p, out) { if (!p) return out; if (p.type === 'Identifier') out.push(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach(function (x) { names(x.value || x.argument, out); }); else if (p.type === 'ArrayPattern') p.elements.forEach(function (x) { names(x, out); }); else if (p.type === 'AssignmentPattern') names(p.left, out); else if (p.type === 'RestElement') names(p.argument, out); return out; }
var isFn = function (t) { return /Function/.test(t.type); };
function kids(t) { var o = []; for (var k in t) { var v = t[k]; if (k === 'type' || k === 'start' || k === 'end') continue; (Array.isArray(v) ? v : [v]).forEach(function (x) { if (x && typeof x.type === 'string') o.push([x, k]); }); } return o; }
function scan(file) {
  var src = fs.readFileSync(file, 'utf8'), tree = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true }), at = function (t) { return path.relative(root, file) + ':' + src.slice(0, t.start).split('\n').length; };
  (function fn(node, outer) {
    var own = {}; (node.params || []).forEach(function (p) { names(p, []).forEach(function (x) { own[x] = { n: 1, param: true }; }); }); if (node.id && isFn(node) && node.type === 'FunctionExpression') own[node.id.name] = own[node.id.name] || { n: 0 };
    (function collect(t, top) { // everything declared in this function, blocks included: the scripts use var
      kids(t).forEach(function (x) { var c = x[0]; if (c.type === 'FunctionDeclaration') put(c.id.name, true, c); if (isFn(c)) return; if (c.type === 'VariableDeclaration') c.declarations.forEach(function (d) { names(d.id, []).forEach(function (q) { put(q, !!d.init, d, c.kind !== 'var'); }); }); if (c.type === 'CatchClause') names(c.param, []).forEach(function (q) { own[q] = own[q] || { n: 1 }; }); if (c.type === 'ClassDeclaration') put(c.id.name, true, c); collect(c); });
    })(node);
    function put(name, init, t, block) { var o = own[name]; if (o && !block && (init || o.param)) bad.push(at(t) + ' declares "' + name + '" again'); if (!o) own[name] = { n: 1 }; }
    var all = function (x) { return own[x] || outer(x); };
    (function use(t) {
      kids(t).forEach(function (x) { var c = x[0], k = x[1]; if (isFn(c)) { (c.params || []).forEach(use); fn(c, all); return; }
        if (c.type === 'Identifier') { var prop = t.type === 'MemberExpression' && k === 'property' && !t.computed || (t.type === 'Property' || t.type === 'PropertyDefinition' || t.type === 'MethodDefinition') && k === 'key' && !t.computed || /^(Labeled|Break|Continue)Statement$/.test(t.type) && k === 'label' || isFn(t) && k === 'id'; if (!prop && !all(c.name) && !(t.type === 'UnaryExpression' && t.operator === 'typeof')) bad.push(at(c) + ' uses "' + c.name + '", which is not declared'); return; }
        use(c); });
    })(node);
  })(tree, function (x) { return KNOWN.indexOf(x) >= 0; }); n++;
}
var dirs = [path.join(root, 'js')], files = []; dirs.forEach(function (d) { fs.readdirSync(d).forEach(function (f) { if (/\.js$/.test(f) && !/\.min\.js$/.test(f)) files.push(path.join(d, f)); }); }); files.push(path.join(root, 'sw.js')); files.forEach(scan);
bad.forEach(function (b) { console.log('FAIL ' + b); }); console.log('names: ' + n + ' scripts read, ' + bad.length + ' to fix'); process.exit(bad.length ? 1 : 0);
