export const serializarJson = (obj: any): any => {
  return JSON.parse(JSON.stringify(obj, (_, value) => (typeof value === 'bigint' ? Number(value) : value)));
};

const formatoData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: 'America/Sao_Paulo' });

/** Formata uma data para exibição, ex.: "18 de dez. de 2026". */
export const formatarData = (data: Date) => formatoData.format(data);

const formatoDataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

/** Formata data e hora para exibição, ex.: "22/12/2026, 14:05". */
export const formatarDataHora = (data: Date) => formatoDataHora.format(data);
