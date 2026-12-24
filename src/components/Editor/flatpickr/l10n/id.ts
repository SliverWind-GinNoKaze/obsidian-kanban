import { FlatpickrFn } from '../types/instance';

/* Indonesian locals for flatpickr */
import { CustomLocale } from '../types/locale';

const fp: FlatpickrFn =
  (typeof window !== 'undefined'
    ? (window as Window & { flatpickr?: FlatpickrFn }).flatpickr
    : undefined) ??
  ({
    l10ns: {},
  } as FlatpickrFn);

export const Indonesian: CustomLocale = {
  weekdays: {
    shorthand: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'],
    longhand: ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
  },

  months: {
    shorthand: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
    longhand: [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ],
  },

  firstDayOfWeek: 1,

  ordinal: () => {
    return '';
  },
  time_24hr: true,
  rangeSeparator: ' - ',
};

fp.l10ns.id = Indonesian;

export default fp.l10ns;
