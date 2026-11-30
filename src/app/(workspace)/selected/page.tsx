import { PropertyFeed } from '@/components/workspace/network/PropertyFeed';

export const metadata = {
  title: 'Feed API',
  description: 'Manage API access to published properties and agency team assignments.',
};

export default function SelectedPage() {
  return <PropertyFeed />;
}
