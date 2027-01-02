/* Runs Python away from the page, so the page never freezes and a long script can be stopped. */
let ready, known = {};
const post = (type, x) => self.postMessage({ type, ...x });
const SETUP = `
import io, sys, base64, json, ast, math
import pandas as pd, numpy as np
pd.set_option("display.width", 110); pd.set_option("display.max_columns", 20)
def _dl_table(v):
    if isinstance(v, pd.Series): v = v.to_frame(v.name if v.name is not None else "value")
    if not isinstance(v, pd.DataFrame): return None
    if not isinstance(v.index, pd.RangeIndex): v = v.reset_index(drop=v.index.nlevels == 1 and v.index.name is None and pd.api.types.is_integer_dtype(v.index))
    if isinstance(v.columns, pd.MultiIndex): v.columns = ["_".join(str(p) for p in c if str(p)) for c in v.columns]
    total = len(v); v = v.head(5000); rows = []
    def cell(x):
        if x is None or (isinstance(x, float) and not math.isfinite(x)) or x is pd.NaT: return None
        if isinstance(x, (bool, np.bool_)): return "Yes" if x else "No"
        if isinstance(x, (int, np.integer)): return int(x)
        if isinstance(x, (float, np.floating)): return None if not math.isfinite(float(x)) else float(x)
        return str(x)
    for r in v.itertuples(index=False, name=None): rows.append([cell(x) for x in r])
    return {"cols": [str(c) for c in v.columns], "rows": rows, "total": total}
def _dl_run(code, env):
    tree = ast.parse(code, "your code"); last = None
    if tree.body and isinstance(tree.body[-1], ast.Expr): last = ast.Expression(tree.body.pop().value)
    exec(compile(tree, "your code", "exec"), env)
    v = eval(compile(last, "your code", "eval"), env) if last is not None else None
    out = {"table": _dl_table(v), "text": "", "images": []}
    mod = type(v).__module__ or ""
    if v is not None and out["table"] is None and not mod.startswith("matplotlib") and not (isinstance(v, (list, tuple, np.ndarray)) and len(v) and (type(np.ravel(np.array(v, dtype=object))[0]).__module__ or "").startswith("matplotlib")): out["text"] = repr(v)
    if "matplotlib.pyplot" in sys.modules:
        import matplotlib.pyplot as plt
        for n in plt.get_fignums():
            b = io.BytesIO(); plt.figure(n).savefig(b, format="png", dpi=140, bbox_inches="tight"); out["images"].append(base64.b64encode(b.getvalue()).decode())
        plt.close("all")
    return json.dumps(out)
`;
const STYLE = `
import matplotlib; matplotlib.use("agg")
import matplotlib.pyplot as plt
plt.rcParams.update({"figure.facecolor":"#283b36","axes.facecolor":"#283b36","savefig.facecolor":"#283b36","text.color":"#e7e4d9","axes.labelcolor":"#b3b6ad","xtick.color":"#b3b6ad","ytick.color":"#b3b6ad","axes.edgecolor":"#414e49","grid.color":"#414e49","axes.titlecolor":"#e7e4d9","axes.spines.top":False,"axes.spines.right":False,"figure.figsize":(8,4.3),"font.size":11,"axes.prop_cycle":plt.cycler(color=["#d08040","#3b93d6","#b0902a","#c464b0","#2a9d78"])})
`;
async function boot(base) {
  post('state', { text: 'Getting Python' }); importScripts(base + 'pyodide.js');
  const py = await loadPyodide({ indexURL: base, stdout: t => post('out', { text: t }), stderr: () => {} });
  post('state', { text: 'Getting pandas' }); await py.loadPackage(['pandas'], { messageCallback: () => {}, errorCallback: () => {} }); py.runPython(SETUP); return py;
}
self.onmessage = async ({ data: m }) => {
  try {
    const py = await (ready ||= boot(m.base)); if (m.type === 'boot') return post('ready');
    if (/matplotlib|sklearn|scipy|\.plot\b/.test(m.code)) { const need = [/matplotlib|\.plot\b/.test(m.code) && 'matplotlib', /sklearn/.test(m.code) && 'scikit-learn', /scipy/.test(m.code) && 'scipy'].filter(n => n && !known[n]); if (need.length) { post('state', { text: 'Getting ' + need.join(' and ') }); await py.loadPackage(need, { messageCallback: () => {}, errorCallback: () => {} }); need.forEach(n => { known[n] = 1; }); if (need.includes('matplotlib')) py.runPython(STYLE); } }
    post('state', { text: 'Running' }); const env = py.globals.get('dict')(); env.set('__name__', '__main__'); py.globals.set('_dl_csv', py.toPy(m.tables));
    env.set('pd', py.globals.get('pd')); env.set('np', py.globals.get('np')); if (known.matplotlib) env.set('plt', py.globals.get('plt'));
    const frames = py.runPython('{k: pd.read_csv(io.StringIO(v)) for k, v in _dl_csv.items()}'); for (const k of Object.keys(m.tables)) env.set(k, frames.get(k));
    const t = performance.now(); py.globals.set('_dl_env', env); py.globals.set('_dl_code', m.code); const out = JSON.parse(py.runPython('_dl_run(_dl_code, _dl_env)')); post('done', { id: m.id, out, ms: Math.round(performance.now() - t) });
  } catch (e) { const s = String(e?.message || e), L = s.trim().split('\n'), line = [...s.matchAll(/File "your code", line (\d+)/g)].pop(); post('fail', { id: m.id, boot: !/Traceback|Error:/.test(s), text: (line ? `Line ${line[1]}: ` : '') + L[L.length - 1].slice(0, 400) }); }
};
