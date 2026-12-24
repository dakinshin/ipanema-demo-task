type IcsBooking = {
  id: string;
  businessName: string;
  businessAddress: string | null;
  startsAt: string;
  endsAt: string;
  format: 'INDIVIDUAL' | 'GROUP';
  note: string | null;
  status: string;
};

function icsDate(value: string) {
  return new Date(value)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcs(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function downloadBookingIcs(booking: IcsBooking) {
  const summary = booking.note
    ? `${booking.businessName} — ${booking.note}`
    : booking.businessName;
  const description = [
    booking.format === 'GROUP' ? 'Групповое занятие' : 'Индивидуальное занятие',
    booking.note ? `Примечание: ${booking.note}` : null,
  ].filter(Boolean).join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ipanema Dance Studio//Booking//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.id}@ipanema-booking`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(booking.startsAt)}`,
    `DTEND:${icsDate(booking.endsAt)}`,
    `SUMMARY:${escapeIcs(summary)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    booking.businessAddress ? `LOCATION:${escapeIcs(booking.businessAddress)}` : null,
    booking.status === 'CANCELLED' ? 'STATUS:CANCELLED' : 'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const fileName = `${booking.businessName}-${booking.startsAt.slice(0, 10)}.ics`
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  link.href = url;
  link.download = fileName || 'booking.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
