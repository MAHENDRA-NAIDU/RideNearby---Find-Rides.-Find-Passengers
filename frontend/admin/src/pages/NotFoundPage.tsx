import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import Button from '../components/common/Button';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="py-24 flex flex-col items-center justify-center text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-700 flex items-center justify-center">
        <AlertCircle className="w-6 h-6" />
      </div>
      <h1 className="font-serif text-3xl font-bold text-forest-900">Page Not Found</h1>
      <p className="text-xs text-warmbrown-500 max-w-sm">
        The requested administration page does not exist or you do not have permission to view it.
      </p>
      <Button
        variant="primary"
        size="sm"
        onClick={() => navigate('/')}
        icon={<ArrowLeft className="w-4 h-4" />}
      >
        Back to Overview
      </Button>
    </div>
  );
};

export default NotFoundPage;

