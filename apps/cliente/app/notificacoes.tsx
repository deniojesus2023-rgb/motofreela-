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
import { FormError, NotificationCenter, PushPromptCard } from '@motofreela/ui/native';
import { useCompanyMode } from '../src/company';
import { goBack } from '../src/nav';
import { enableWebPush } from '../src/push';
import { nextPrizeProgress, useMyRewards } from '../src/rewards';
import { supabase } from '../src/supabase';

/** 29a / 29e · Central de notificações do cliente e do modo empresa. */
export default function Notificacoes() {
  const { client, profile } = useAuth();
  const { items, markAllRead, markManyRead, reload, remove, clearAll, hasMore, loadMore } =
    useInboxContext();
  const { company } = useCompanyMode();
  const role = company ? 'empresa' : 'cliente';
  const [filter, setFilter] = useState('todas');
  const [error, setError] = useState<string | null>(null);
  const { data: rewards } = useMyRewards();
  const { pending, refs, now, reloadPending } = useNotificationCenterData(client, items, {
    myId: profile?.id,
  });

  const hint = useMemo(() => {
    if (!rewards) return undefined;
    const n = nextPrizeProgress(rewards);
    return n.name ? n.text + '.' : undefined;
  }, [rewards]);

  const model = useMemo(
    () =>
      items
        ? ncFilter(
            buildNotificationCenter(role, items, pending, refs, now, { rewardsHint: hint }),
            filter,
          )
        : null,
    [items, pending, refs, now, role, filter, hint],
  );

  const open = (it: NCItem) => {
    if (it.ids.length) void markManyRead(it.ids);
    if (it.url) router.push(it.url as never);
  };

  const act = async (it: NCItem, action: string) => {
    if (it.ids.length) void markManyRead(it.ids);
    if (action === 'acompanhar') return void router.push(it.url as never);
    if (action === 'avaliar') {
      const id = it.url?.match(/[0-9a-f-]{36}/)?.[0];
      return void router.push(id ? `/pedido/comprovante?id=${id}` : (it.url as never));
    }
    if (action === 'aprovar' || action === 'recusar') {
      const { error } = await client.rpc('company_decide_order', {
        p_order: it.ref!,
        p_approve: action === 'aprovar',
      });
      setError(error ? rpcMessage(error) : null);
      await Promise.all([reloadPending(), reload()]);
    }
  };

  return (
    <NotificationCenter
      subtitle={company ? `${company.trade_name} · empresa` : undefined}
      filters={NC_FILTERS[role]}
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
              reason="Saiba na hora quando o motoboy aceitar, coletar e entregar."
              onEnable={() => enableWebPush(supabase, profile.id)}
            />
          ) : null}
        </>
      }
    />
  );
}
