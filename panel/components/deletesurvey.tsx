import { useRouter } from 'expo-router';
import type { Survey } from '@/lib/api.ts';
import { t } from '@/lib/i18n.ts';
import { Sure, useDo } from './do.tsx';

export function DeleteSurvey({ survey }: { survey: Survey }) {
  const router = useRouter();
  const { act } = useDo();
  const go = async () => {
    const ok = await act((api) => api.remove(`surveys/${survey.id}/`), t('{name} is deleted', { name: survey.name }), survey.id);
    if (ok) router.dismissTo('/surveys' as never);
    return ok;
  };
  return <Sure button={t('Delete')} title={t('Delete {name}?', { name: survey.name })} yes={t('Delete it')} onYes={go}>{t('The answers stay in your events.')}</Sure>;
}
