import { ComponentGallery } from '@motofreela/ui/native';
import { MOTOBOY_TABS } from '../src/tabs';
import { useAppearance } from '../src/themePreference';

export default function Preview() {
  const { preference, setPreference } = useAppearance();
  return (
    <ComponentGallery
      app="motoboy"
      tabs={MOTOBOY_TABS}
      themePreference={preference}
      onThemeChange={setPreference}
    />
  );
}
