import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import { AuthLayout, Button, HeroIcon, Skeleton, Text } from '@motofreela/ui/native';
import { brl } from '../../src/food';
import {
  claimCustomerRef,
  CUSTOMER_REF_FORMAT,
  customerRef,
  type ClaimResult,
} from '../../src/customerRef';

/** Convite do Rewards (link /r/{código}): mostra o presente e guarda o código até a pessoa entrar. */
export default function Convite() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const code = (raw ?? '').trim().toUpperCase();
  const valid = CUSTOMER_REF_FORMAT.test(code);
  const { client, status, profile } = useAuth();
  const [preview, setPreview] = useState<
    { name: string; coupon_value: number | null } | null | undefined
  >(undefined);
  const [claim, setClaim] = useState<ClaimResult | null>(null);
  const logged = status === 'logado' && !!profile;

  useEffect(() => {
    if (!valid) return setPreview(null);
    void client
      .rpc('customer_referral_preview', { p_code: code })
      .then(({ data }) =>
        setPreview((data as unknown as { name: string; coupon_value: number | null }) ?? null),
      );
  }, [client, code, valid]);

  useEffect(() => {
    if (!preview) return;
    if (!logged) void customerRef.set(code);
    else if (profile?.role === 'cliente') void claimCustomerRef(client, code).then(setClaim);
  }, [preview, logged, profile?.role, client, code]);

  const gift = preview?.coupon_value ? brl(preview.coupon_value) : 'um desconto';

  if (preview === undefined) {
    return (
      <AuthLayout headerTitle="Convite">
        <Skeleton height={260} rounded={26} />
      </AuthLayout>
    );
  }
  if (!preview) {
    return (
      <AuthLayout headerTitle="Convite">
        <View style={styles.center}>
          <HeroIcon name="SearchX" tone="warning" />
          <Text variant="title2" align="center">
            Convite não encontrado
          </Text>
          <Text tone="secondary" align="center">
            Confira o link com quem te convidou. Você ainda pode pedir no MotoFreela Food.
          </Text>
          <Button
            label="Ver restaurantes"
            onPress={() => router.replace('/(tabs)/food')}
            style={styles.full}
          />
        </View>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      headerTitle="Convite"
      footer={
        logged ? (
          <Button
            label="Ver restaurantes"
            iconRight="ArrowRight"
            onPress={() => router.replace('/(tabs)/food')}
          />
        ) : (
          <>
            <Button
              label="Criar conta e ganhar"
              iconRight="ArrowRight"
              onPress={() => router.push('/(auth)')}
            />
            <Button
              label="Ver restaurantes primeiro"
              variant="ghost"
              onPress={() => router.push('/(tabs)/food')}
            />
          </>
        )
      }
    >
      <View style={styles.hero}>
        <Text variant="caption" color={palette.graphite} style={styles.eyebrow}>
          MotoFreela Food
        </Text>
        <Text style={styles.title} color={palette.graphite}>
          {preview.name} te deu {gift} no primeiro pedido.
        </Text>
        <Text variant="body" color={palette.graphite}>
          Peça nos restaurantes da cidade com entrega por motoboy parceiro. O desconto entra sozinho
          no checkout do seu primeiro pedido.
        </Text>
      </View>
      {logged && claim ? (
        <View style={[styles.result, { backgroundColor: claim.ok ? '#DCFCE7' : '#FEF3C7' }]}>
          <Text variant="bodyStrong" color={claim.ok ? '#166534' : '#92400E'}>
            {claim.ok
              ? `Pronto! O cupom ${claim.coupon ?? ''} já está em Meus benefícios.`
              : (claim.reason ?? 'Este convite não vale para a sua conta.')}
          </Text>
        </View>
      ) : null}
      <View style={styles.steps}>
        {[
          'Crie sua conta com o seu celular',
          'Escolha um restaurante no Food',
          `${gift} de desconto no primeiro pedido`,
        ].map((t, i) => (
          <View key={t} style={styles.step}>
            <View style={styles.num}>
              <Text variant="small" color={palette.lime} style={styles.bold}>
                {i + 1}
              </Text>
            </View>
            <Text variant="body" style={styles.flex}>
              {t}
            </Text>
          </View>
        ))}
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  full: { alignSelf: 'stretch' },
  center: { alignItems: 'center', gap: 14, paddingTop: 40 },
  eyebrow: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.7 },
  hero: { gap: 12, padding: 22, borderRadius: 26, backgroundColor: palette.lime },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -1,
    lineHeight: 31,
  },
  result: { padding: 14, borderRadius: 16 },
  steps: { gap: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  num: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
