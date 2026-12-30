import { FormEvent, useEffect, useState } from 'react';
import { asApiError, bookAppointment, bookingSlots, BookingSlots, MyAppointment, Service } from './api';
import { Loaded, serviceLabel, useSave } from './admin-shared';
import { bucharestDay, formatDay, formatTimes, nextWeekday } from './bucharest-time';
import { ErrorMessage, Notice } from './Message';

type Slot = BookingSlots['slots'][number];

const startOf = (slot: Slot) => formatTimes(slot.windowStart, slot.windowEnd).slice(0, 5);

/** The free hours of a service on a day; `version` asks again, keeping the shown hours until the answer. */
function useSlots(serviceId: string, day: string, version: number): Loaded<BookingSlots> {
  const key = `${serviceId} ${day}`;
  const [answer, setAnswer] = useState<{ key: string; state: Loaded<BookingSlots> } | null>(null);

  useEffect(() => {
    if (!serviceId || !day) return;
    let stale = false;
    const show = (state: Loaded<BookingSlots>) => !stale && setAnswer({ key, state });
    bookingSlots(serviceId, day).then(
      (data) => show({ kind: 'ready', data }),
      (caught) => show({ kind: 'failed', message: asApiError(caught).message }),
    );
    // An answer for a service or day no longer chosen is dropped.
    return () => {
      stale = true;
    };
  }, [key, serviceId, day, version]);

  return answer?.key === key ? answer.state : { kind: 'loading' };
}

interface BookingFormProps {
  services: Service[];
  version: number;
  onBooked: (saved: MyAppointment) => Promise<void>;
  /** The server refused: the free hours have probably changed. */
  onRefused: () => Promise<void>;
}

/** DS-015 (D-031): the service, the day, then one of the free hours; every rule is the server's. */
export function BookingForm({ services, version, onBooked, onRefused }: BookingFormProps) {
  const today = bucharestDay(new Date());
  const [picked, setPicked] = useState('');
  const [day, setDay] = useState(() => nextWeekday(today));
  const [chosen, setChosen] = useState<string | null>(null);
  const booking = useSave();
  const serviceId = services.some((service) => service.id === picked) ? picked : (services[0]?.id ?? '');
  const slots = useSlots(serviceId, day, version);

  if (services.length === 0) return <Notice text="Acum nu se pot face programări. Întreabă la ghișeu." />;

  function change(apply: () => void) {
    booking.setError(null);
    setChosen(null);
    apply();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slot = slots.kind === 'ready' && slots.data.slots.find((each) => each.windowStart === chosen);
    if (!slot) {
      booking.setError('Alege ora.');
      return;
    }
    let saved: MyAppointment | null = null;
    await booking.run(async () => {
      saved = await bookAppointment({ serviceId, windowStart: slot.windowStart });
    });
    setChosen(null);
    await (saved ? onBooked(saved) : onRefused());
  }

  return (
    <form className="add-form" onSubmit={handleSubmit} noValidate aria-busy={booking.saving}>
      <h2>Fă o programare</h2>
      <div className="appointment-fields booking">
        <div className="field">
          <label htmlFor="booking-service">Serviciul</label>
          <select id="booking-service" value={serviceId} onChange={(event) => change(() => setPicked(event.target.value))}>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {serviceLabel(service)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="booking-day">Ziua</label>
          <input id="booking-day" type="date" min={today} value={day} onChange={(event) => change(() => setDay(event.target.value))} />
        </div>
      </div>
      {!day && <Notice text="Alege ziua." />}
      {day && slots.kind === 'loading' && <p className="subtitle">Se caută orele libere…</p>}
      {day && slots.kind === 'failed' && <ErrorMessage text={slots.message} />}
      {day && slots.kind === 'ready' && slots.data.slots.length === 0 && (
        <Notice text={slots.data.closed ?? `Nu mai sunt ore libere ${formatDay(day)}. Alege altă zi.`} />
      )}
      {slots.kind === 'ready' && <Hours slots={slots.data.slots} chosen={chosen} disabled={booking.saving} onChoose={setChosen} />}
      {booking.error && <ErrorMessage text={booking.error} />}
      {slots.kind === 'ready' && slots.data.slots.length > 0 && (
        <button className="button" type="submit" disabled={booking.saving}>
          {booking.saving ? 'Se face programarea…' : 'Fă programarea'}
        </button>
      )}
    </form>
  );
}

interface HoursProps {
  slots: Slot[];
  chosen: string | null;
  disabled: boolean;
  onChoose: (windowStart: string) => void;
}

/** The free hours, one radio each, before and after noon. */
function Hours({ slots, chosen, disabled, onChoose }: HoursProps) {
  const parts = [
    { name: 'Dimineața', slots: slots.filter((slot) => startOf(slot) < '12:00') },
    { name: 'După-amiaza', slots: slots.filter((slot) => startOf(slot) >= '12:00') },
  ];
  return parts
    .filter((part) => part.slots.length > 0)
    .map((part) => (
      <fieldset key={part.name} className="slots" disabled={disabled}>
        <legend>{part.name}</legend>
        <div className="slot-grid">
          {part.slots.map((slot) => (
            <label key={slot.windowStart} className="slot">
              <input type="radio" name="slot" checked={chosen === slot.windowStart} onChange={() => onChoose(slot.windowStart)} />
              <span>{startOf(slot)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    ));
}
