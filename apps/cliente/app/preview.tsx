import { ComponentGallery } from '@motofreela/ui/native';
import { CLIENTE_TABS } from '../src/tabs';

export default function Preview() {
  return <ComponentGallery app="cliente" tabs={CLIENTE_TABS} />;
}
