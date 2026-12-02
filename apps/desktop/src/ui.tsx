import { AlertCircle, Box, CheckCircle2, Inbox, LoaderCircle, X } from "lucide-react";
import { ReactNode, useEffect } from "react";

export function LoadingState({ label = "Loading…" }: { label?: string }) { return <div className="state"><LoaderCircle className="animate-spin" />{label}</div>; }
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) { return <div className="state error"><AlertCircle /><div><strong>Unable to load this area</strong><p>{message}</p>{retry && <button onClick={retry}>Try again</button>}</div></div>; }
export function EmptyState({ title, detail, icon }: { title: string; detail: string; icon?: ReactNode }) { return <div className="empty">{icon ?? <Inbox />}<h3>{title}</h3><p>{detail}</p></div>; }
export function MetricPlaceholder({ label, detail }: { label: string; detail: string }) { return <article className="metric-placeholder"><span>{label}</span><strong>—</strong><p>{detail}</p></article>; }
export function Toast({ message, dismiss }: { message: string; dismiss: () => void }) { useEffect(()=>{const timer=window.setTimeout(dismiss,5000);return()=>window.clearTimeout(timer);},[dismiss]);return <div className="toast" role="status" aria-live="polite"><CheckCircle2 />{message}<button aria-label="Dismiss notification" onClick={dismiss}><X size={16} /></button></div>; }
export function ModuleEmpty({ title }: { title: string }) { return <EmptyState title={`${title} is not available yet`} detail="This module will show real business records when it is implemented. No sample figures are displayed." icon={<Box />} />; }
