import { router } from 'expo-router';
import { BrandWelcome, LimeWord } from '@motofreela/ui/native';

/** 15a · Boas-vindas parceiro (sempre escuro) */
export default function BoasVindasParceiro() {
  return (
    <BrandWelcome
      variant="dark"
      badge="Parceiro"
      title={
        <>
          Trabalhe quando quiser. Receba no <LimeWord>Pix</LimeWord>.
        </>
      }
      text="Cadastro gratuito. Você define preço e horário."
      primary={{
        label: 'Quero ser parceiro',
        onPress: () => router.push({ pathname: '/(auth)/telefone', params: { modo: 'cadastro' } }),
      }}
      secondary={{
        label: 'Já tenho cadastro',
        onPress: () => router.push({ pathname: '/(auth)/telefone', params: { modo: 'entrar' } }),
      }}
    />
  );
}
