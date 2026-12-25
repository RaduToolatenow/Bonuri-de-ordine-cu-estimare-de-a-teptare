import { FormEvent, Fragment, ReactNode, useCallback, useEffect, useState } from 'react';
import { serviceLabel } from './admin-shared';
import { asApiError, Report, report as loadReport, User } from './api';
import { bucharestDay, formatPeriod } from './bucharest-time';
import { ErrorMessage, Notice } from './Message';
import { ROLE_LABELS } from './roles';
import { useLogout } from './useLogout';

const NONE = '—';
// A no-break space keeps "min" with its number.
const minutes = (mean: number | null) => (mean === null ? NONE : mean === 0 ? 'sub 1\u00a0min' : `${mean}\u00a0min`);
const twoDigits = (hour: number) => String(hour).padStart(2, '0');
const hourText = (hour: number) => `${twoDigits(hour)}:00–${twoDigits(hour + 1)}:00`;

interface ReportsPageProps {
  user: User;
  onLoggedOut: () => void;
  /** An admin goes back to the admin screen, a supervisor to the console. */
  onBack: () => void;
}

/** DS-012 (R-09, D-029): the report of a period, today's first; it changes only on Arată raportul. */
export function ReportsPage({ user, onLoggedOut, onBack }: ReportsPageProps) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [today] = useState(() => bucharestDay(new Date()));
  const { leaving, logoutError, leave } = useLogout(onLoggedOut);

  const load = useCallback(async (from: string, to: string) => {
    setLoading(true);
    setError(null);
    try {
      setReport(await loadReport(from, to));
    } catch (caught) {
      setError(asApiError(caught).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load(today, today);
  }, [load, today]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void load(String(data.get('from')), String(data.get('to')));
  }

  return (
    <main className="page-center">
      <div className="card console admin" aria-busy={loading}>
        <p className="brand">Bonuri de ordine</p>
        <h1>Rapoarte</h1>
        <p className="subtitle">
          {user.fullName} · {ROLE_LABELS[user.role]}
        </p>
        <form className="report-period" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="report-from">De la</label>
            <input id="report-from" name="from" type="date" defaultValue={today} />
          </div>
          <div className="field">
            <label htmlFor="report-to">Până la</label>
            <input id="report-to" name="to" type="date" defaultValue={today} />
          </div>
          {error && <ErrorMessage text={error} />}
          <button className="button" type="submit" disabled={loading}>
            {loading ? 'Se calculează…' : 'Arată raportul'}
          </button>
        </form>
        {loading && !report && <p className="subtitle">Se calculează raportul…</p>}
        {report && <ReportView report={report} />}
        {logoutError && <ErrorMessage text={logoutError} />}
        <div className="footer-actions">
          <button className="button button-secondary" type="button" onClick={onBack} disabled={leaving}>
            {user.role === 'ADMIN' ? 'Administrare' : 'Consola ghișeului'}
          </button>
          <button className="button button-secondary" type="button" onClick={leave} disabled={leaving}>
            {leaving ? 'Se închide sesiunea…' : 'Ieși din cont'}
          </button>
        </div>
      </div>
    </main>
  );
}

function ReportView({ report }: { report: Report }) {
  const { from, to, totals, peakHours, services, counters, hours } = report;
  const today = bucharestDay(new Date());
  const title = <h2 className="report-title">{formatPeriod(from, to)}</h2>;
  if (totals.taken === 0) {
    return (
      <>
        {title}
        <Notice text="Niciun bon în această perioadă. Alege alte zile." />
      </>
    );
  }
  return (
    <>
      {title}
      <dl className="report-totals">
        <Total label="Bonuri luate">{totals.taken}</Total>
        <Total label="Ora de vârf">
          {peakHours.map((hour, i) => (
            <Fragment key={hour}>
              {i > 0 && (i === peakHours.length - 1 ? ' și ' : ', ')}
              <span className="report-hour">{hourText(hour)}</span>
            </Fragment>
          ))}
        </Total>
        <Total label="Absenți">{totals.absent}</Total>
        <Total label="Nechemați">{totals.neverCalled}</Total>
      </dl>
      <ReportTable
        caption="Pe servicii"
        heads={['Serviciul', 'Luate', 'Așteptare medie', 'Servire medie', 'Absenți', 'Nechemați']}
        rows={services.map((row) => ({
          key: row.id,
          name: serviceLabel(row),
          cells: [row.taken, minutes(row.meanWaitMin), minutes(row.meanServiceMin), row.absent, row.neverCalled],
        }))}
      />
      <ReportTable
        caption="Pe ghișee"
        heads={['Ghișeul', 'Chemate', 'Așteptare medie', 'Servire medie']}
        rows={counters.map((row) => ({ key: row.id, name: row.name, cells: [row.called, minutes(row.meanWaitMin), minutes(row.meanServiceMin)] }))}
      />
      <ReportTable
        caption="Pe ore"
        heads={['Ora', 'Luate', 'Așteptare medie', 'Servire medie']}
        rows={hours.map((row) => ({
          key: row.hour,
          name: (
            <>
              {hourText(row.hour)}
              {peakHours.includes(row.hour) && (
                <>
                  {' '}
                  <span className="report-peak">Vârf</span>
                </>
              )}
            </>
          ),
          cells: [row.taken, minutes(row.meanWaitMin), minutes(row.meanServiceMin)],
        }))}
      />
      <p className="report-note">
        Absenți: chemați, dar nu au venit. Nechemați: încă așteptau la sfârșitul zilei.
        {from <= today && today <= to && ' Bonurile de azi care așteaptă nu sunt numărate încă.'} „{NONE}” înseamnă că nu există încă măsurători.
      </p>
    </>
  );
}

function Total({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

interface ReportTableProps {
  caption: string;
  /** The first one names the rows. */
  heads: string[];
  rows: { key: string | number; name: ReactNode; cells: (string | number)[] }[];
}

/** On a phone each row becomes a block, so every cell carries its column's name for the CSS. */
function ReportTable({ caption, heads, rows }: ReportTableProps) {
  if (rows.length === 0) return null;
  return (
    <table className="report-table">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {heads.map((head) => (
            <th key={head} scope="col">
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row">{row.name}</th>
            {row.cells.map((cell, i) => (
              <td key={heads[i + 1]} data-label={heads[i + 1]}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
