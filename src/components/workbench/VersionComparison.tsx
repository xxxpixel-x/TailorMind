import { Fragment, useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import type { LiangYiPlanPackage } from "@/lib/types";
import { comparePlans, planVersions } from "@/lib/workbench-versions";
import { shortTime } from "@/lib/workbench-time";

export default function VersionComparison({ pkg, busy, onBack, onRestore }: {
  pkg: LiangYiPlanPackage; busy: boolean; onBack: () => void; onRestore: (number: number) => void;
}) {
  const versions = planVersions(pkg);
  const current = versions[versions.length - 1];
  const [pair, setPair] = useState<[number, number?]>([versions[0].number]);
  const [anchor, setAnchor] = useState<number>();
  const [all, setAll] = useState(false);
  const [notice, setNotice] = useState("");
  const old = versions.find(v => v.number === pair[0]) ?? versions[0];
  const next = versions.find(v => v.number === pair[1]) ?? current;
  const rows = comparePlans(old.snapshot, next.snapshot).filter(row => all || row.changed);
  const canRestore = !busy && old.number !== current.number && comparePlans(old.snapshot, current.snapshot).some(row => row.changed);

  function select(number: number) {
    setNotice("");
    if (anchor !== undefined && anchor !== number && versions.some(v => v.number === anchor)) {
      setPair([Math.min(anchor, number), Math.max(anchor, number)]);
      setAnchor(undefined);
    } else {
      setPair([number === current.number ? old.number : number]);
      setAnchor(number);
    }
  }
  function restore() {
    if (!canRestore || !window.confirm("确定将当前方案恢复到 v" + old.number + "？此次恢复会记入台账并生成新版本。")) return;
    onRestore(old.number);
    setPair([current.number]); setAnchor(undefined); setNotice("已恢复到 v" + old.number + "，已记入台账。");
  }
  return <div className="wrap">
    <div className="s3bar">
      <button className="ghost" onClick={onBack}><ArrowLeft />返回设计单</button>
      <div className="vcompare-selects">
        <label className="vcompare-sel">
          <span>基准</span>
          <select aria-label="基准版本" value={old.number} onChange={e => {
            const base = Number(e.target.value);
            setNotice(""); setAnchor(undefined);
            setPair([base, next.number]);
          }}>
            {versions.map(v => <option key={v.number} value={v.number}>v{v.number} · {v.action}</option>)}
          </select>
        </label>
        <span className="vcompare-arrow" aria-hidden="true">→</span>
        <label className="vcompare-sel">
          <span>对比</span>
          <select aria-label="对比版本" value={next.number} onChange={e => {
            const target = Number(e.target.value);
            setNotice(""); setAnchor(undefined);
            setPair([old.number, target]);
          }}>
            {versions.map(v => <option key={v.number} value={v.number}>v{v.number} · {v.action}</option>)}
          </select>
        </label>
      </div>
    </div>
    <div className="vline" role="group" aria-label="版本时间线">{versions.map((v, i) => <Fragment key={v.number}>
      {i > 0 && <span className="ar" aria-hidden="true">›</span>}
      <button className={"vchip" + (v === next ? " b" : v === old ? " a" : "") + (anchor === v.number ? " anchored" : "")} onClick={() => select(v.number)}
        aria-pressed={v === old || v === next} title={"点击选择 v" + v.number}>
        <b>v{v.number}</b>
        {v === old && <span className="vtag">基准</span>}
        {v === next && <span className="vtag">对比</span>}
        {anchor === v.number && <span className="vtag">已选起点</span>}
        <span>{shortTime(v.at)} · {v.action}{v === current && " · 最新"}</span>
      </button>
    </Fragment>)}</div>
    <div className="panel vtable" role="table" aria-label="方案字段对比">
      <div className="vrow h" role="row">
        <span role="columnheader">字段</span>
        <span role="columnheader"><b>v{old.number}</b>基准 · {shortTime(old.at)}</span>
        <span role="columnheader"><b>v{next.number}</b>{next === current ? "对比 · 最新" : `对比 · ${shortTime(next.at)}`}</span>
      </div>
      {rows.map(row => {
        const origin = next.origins[row.key] ?? next;
        const askChanges = row.key === "asks" ? versions.filter(v =>
          v.number > old.number && v.number <= next.number && v.origins.asks?.number === v.number) : [];
        const sources = askChanges.length ? askChanges : [origin];
        const showOrigin = next.number - old.number > 1 && sources.length > 0;
        return <div className={"vrow " + (row.changed ? "chg" : "same")} role="row" key={row.key}>
          <span role="rowheader" className="k">{row.label}</span><span role="cell" className="old">{row.old}</span>
          <span role="cell" className="new">{row.changed ? <>{row.value}{showOrigin && <small className="why">{sources.map(v =>
            "v" + v.number + " · " + v.action).join("；")}</small>}</> : "—"}</span></div>;
      })}
      {!rows.length && <p className="empty">{versions.length === 1 ? "暂无历史版本" : "所选版本间无字段变更"}</p>}
    </div><div className="vfoot"><span className="tg">{["只看改动", "全部字段"].map((label, i) =>
      <button key={label} aria-pressed={all === !!i} className={all === !!i ? "on" : ""} onClick={() => setAll(!!i)}>{label}</button>)}</span>
      <button className="ghost danger" onClick={restore} disabled={!canRestore}><RotateCcw />恢复到 v{old.number}</button></div>
    {notice && <p role="status" className="input-notice">{notice}</p>}
  </div>;
}
