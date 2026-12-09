import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import {
  NC_FILTERS,
  buildNotificationCenter,
  ncCountdown,
  ncFilter,
  ncTime,
  useAuth,
  useInboxContext,
  useNotificationCenterData,
  type NCItem,
} from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import {
  FormError,
  NotificationCenter,
  NotificationWhatsAppRow,
  PushPromptCard,
} from '@motofreela/ui/native';
import { goBack } from '../src/nav';
import { enableWebPush } from '../src/push';
import { supabase } from '../src/supabase';

/** 29b / 29c · Central de notificações do Parceiro (claro e escuro). */
export default function Notificacoes() {
  const { client, profile } = useAuth();
  const { items, markAllRead, markManyRead, reload, remove, clearAll, hasMore, loadMore } =
    useInboxContext();
  const [filter, setFilter] = useState('todas');
  const [error, setError] = useState<string | null>(null);
  const { pending, refs, now, reloadPending } = useNotificationCenterData(client, items, {
    myId: profile?.id,
  });

  const model = useMemo(
    () =>
      items
        ? ncFilter(buildNotificationCenter('parceiro', items, pending, refs, now), filter)
        : null,
    [items, pending, refs, now, filter],
  );

  const open = (it: NCItem) => {
    if (it.ids.length) void markManyRead(it.ids);
    if (it.url) router.push(it.url as never);
  };

  const act = async (it: NCItem, action: string) => {
    if (it.ids.length) void markManyRead(it.ids);
    if (action === 'detalhes') return void router.push(`/oferta/${it.pending?.id}` as never);
    if (action === 'aceitar' && it.pending) {
      setError(null);
      const { error: e } = await supabase.rpc('respond_offer', {
        p_offer_id: it.pending.id,
        p_accept: true,
      });
      if (e) {
        setError(rpcMessage(e));
        await reloadPending();
        return;
      }
      await Promise.all([reloadPending(), reload()]);
      router.push(`/entrega/${it.pending.ref_id}` as never);
    }
  };

  return (
    <NotificationCenter
      filters={NC_FILTERS.parceiro}
      filter={filter}
      onFilter={setFilter}
      sections={model}
      now={now}
      time={(iso) => ncTime(iso, now)}
      countdown={(d) => ncCountdown(d, now)}
      onBack={() => goBack('/(tabs)')}
      onSettings={() => router.push('/notificacoes-preferencias')}
      onOpen={open}
      onAction={act}
      onMarkAll={() => void markAllRead()}
      onDelete={(list) => remove(list.flatMap((x) => x.ids))}
      onClearAll={clearAll}
      canDelete={(x) => x.ids.length > 0}
      hasMore={hasMore}
      onLoadMore={loadMore}
      header={
        <>
          <FormError message={error} />
          {profile ? (
            <PushPromptCard
              reason="Receba o alerta de nova entrega mesmo com o celular bloqueado."
              onEnable={() => enableWebPush(supabase, profile.id)}
            />
          ) : null}
        </>
      }
      footer={<NotificationWhatsAppRow onPress={() => router.push('/whatsapp')} />}
    />
  );
}
