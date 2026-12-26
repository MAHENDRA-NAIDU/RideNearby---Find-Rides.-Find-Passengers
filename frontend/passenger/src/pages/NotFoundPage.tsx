import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';
import Button from '../components/common/Button';
import Card from '../components/common/Card';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="max-w-md mx-auto px-4 py-24 text-center">
      <Card variant="elevated" padding="lg" className="space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-cherry-600/10 text-cherry-600 flex items-center justify-center mx-auto">
          <MapPinOff className="w-8 h-8" />
        </div>
        <h2 className="font-serif text-3xl font-bold text-forest-900">Page Not Found</h2>
        <p className="text-sm text-warmbrown-500">
          The transit corridor or page you are looking for does not exist.
        </p>
        <div className="pt-2">
          <Button variant="primary" size="md" onClick={() => navigate('/')}>
            Return Home
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default NotFoundPage;

