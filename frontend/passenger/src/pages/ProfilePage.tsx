import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Phone,
  Mail,
  AtSign,
  Lock,
  Camera,
  ShieldCheck,
  CheckCircle2,
  Edit2,
  Check,
  X,
  LogOut,
  AlertTriangle,
  MapPin,
  Car,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import authService from '../services/authService';
import { compressImageFile } from '../utils/imageUpload';
import Button from '../components/common/Button';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import Input from '../components/common/Input';

export const ProfilePage: React.FC = () => {
  const { t } = useTranslation();
  const { user, updateUser, logout, logoutAll } = useAuth();
  const navigate = useNavigate();

  // Name & Username editing
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(user?.name || '');
  const [usernameInput, setUsernameInput] = useState(user?.username || '');
  const [editError, setEditError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Photo upload
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Logout all
  const [showLogoutAllConfirm, setShowLogoutAllConfirm] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);

  useEffect(() => {
    setNameInput(user?.name || '');
    setUsernameInput(user?.username || '');
  }, [user]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    setSuccessNotice('');
    setIsUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file);
      const updated = await authService.uploadProfilePhoto(compressed);
      updateUser(updated);
      setSuccessNotice('Profile photo updated successfully.');
    } catch (err: any) {
      setPhotoError(err?.response?.data?.error || err?.message || 'Failed to upload profile photo.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async () => {
    setEditError('');
    setSuccessNotice('');

    if (!nameInput.trim() || nameInput.trim().length < 2) {
      setEditError('Name must be at least 2 characters.');
      return;
    }

    const cleanUsername = usernameInput.trim().toLowerCase().replace(/^@/, '');
    if (cleanUsername && !/^[a-z0-9_.]{3,30}$/.test(cleanUsername)) {
      setEditError('Username must be 3-30 chars (lowercase letters, numbers, _ or .).');
      return;
    }

    setIsSavingProfile(true);
    try {
      const updated = await authService.updateProfile({
        name: nameInput.trim(),
        ...(cleanUsername ? { username: cleanUsername } : {}),
      });
      updateUser(updated);
      setIsEditingProfile(false);
      setSuccessNotice('Profile details updated.');
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'Failed to update profile.';
      setEditError(msg);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setSuccessNotice('');

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (user?.hasPassword && !currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }

    setIsSavingPassword(true);
    try {
      await authService.changePassword(newPassword, user?.hasPassword ? currentPassword : undefined);
      updateUser({ ...user!, hasPassword: true });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessNotice('Password updated successfully.');
    } catch (err: any) {
      setPasswordError(err.response?.data?.error || err.message || 'Failed to update password.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleLogoutCurrent = async () => {
    await logout();
    navigate('/');
  };

  const handleLogoutAllSessions = async () => {
    setIsRevoking(true);
    try {
      await logoutAll();
      navigate('/');
    } catch {
      await logout();
      navigate('/');
    } finally {
      setIsRevoking(false);
    }
  };

  const isDriver = user?.role === 'DRIVER';

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 sm:py-14 space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-warmbrown-500/15">
        <div className="flex items-center gap-4">
          {/* Instagram-style Avatar Uploader */}
          <label className="relative cursor-pointer group shrink-0">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="w-20 h-20 rounded-full object-cover border-2 border-forest-900 shadow-md"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-forest-900 text-cream-100 flex items-center justify-center font-serif text-3xl font-bold shadow-md">
                {(user?.name || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-sage-500 text-forest-900 border-2 border-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <Camera className="w-3.5 h-3.5" />
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              disabled={isUploadingPhoto}
              className="hidden"
            />
          </label>

          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-forest-900">
                {user?.name || 'Your Profile'}
              </h1>
              <Badge variant={isDriver ? 'olive' : 'forest'} size="sm">
                {user?.role || 'PASSENGER'}
              </Badge>
            </div>
            {user?.username && (
              <p className="text-sm font-bold text-olive-700">@{user.username}</p>
            )}
            <p className="text-xs text-warmbrown-500 mt-0.5">
              {isUploadingPhoto ? 'Uploading photo...' : 'Tap your photo to upload or change it'}
            </p>
          </div>
        </div>

        <Button
          variant="olive"
          size="md"
          className="text-sm font-bold shrink-0"
          icon={isDriver ? <Car className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
          onClick={() => navigate(isDriver ? '/driver' : '/map')}
        >
          {isDriver ? 'Open Driver Console' : t('profile.findRideAction')}
        </Button>
      </div>

      {photoError && (
        <div className="p-3.5 rounded-xl bg-cherry-600/10 border border-cherry-600/30 text-xs font-semibold text-cherry-700">
          {photoError}
        </div>
      )}

      {successNotice && (
        <div className="p-4 rounded-xl bg-olive-600/15 border border-olive-600/30 text-sm font-semibold text-olive-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-olive-600 shrink-0" />
            <span>{successNotice}</span>
          </div>
          <button onClick={() => setSuccessNotice('')} className="p-1 hover:bg-olive-600/20 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Account Identity: Name, Username, Email, Phone */}
      <Card variant="elevated" padding="lg" className="space-y-5">
        <div className="flex items-center justify-between border-b border-warmbrown-500/15 pb-3">
          <h2 className="font-serif text-xl font-bold text-forest-900">Profile Details</h2>
          {!isEditingProfile && (
            <button
              onClick={() => setIsEditingProfile(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-forest-900/75 hover:text-forest-900 bg-cream-200/70 hover:bg-cream-200 px-3 py-1.5 rounded-lg transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Name &amp; Username</span>
            </button>
          )}
        </div>

        {isEditingProfile ? (
          <div className="space-y-4">
            <Input
              label="Full Name"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              autoFocus
            />
            <Input
              label="Username"
              placeholder="e.g. suresh_auto"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value.toLowerCase())}
              leftIcon={<AtSign className="w-4 h-4" />}
              error={editError}
            />
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveProfile}
                isLoading={isSavingProfile}
                icon={<Check className="w-4 h-4" />}
              >
                Save Changes
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsEditingProfile(false);
                  setEditError('');
                  setNameInput(user?.name || '');
                  setUsernameInput(user?.username || '');
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-3.5 rounded-xl bg-cream-100/70 border border-warmbrown-500/15">
              <span className="text-[11px] font-bold uppercase text-warmbrown-500 block">Full Name</span>
              <span className="font-bold text-forest-900">{user?.name}</span>
            </div>

            <div className="p-3.5 rounded-xl bg-cream-100/70 border border-warmbrown-500/15">
              <span className="text-[11px] font-bold uppercase text-warmbrown-500 block">Username</span>
              <span className="font-bold text-forest-900">
                {user?.username ? `@${user.username}` : 'Not set yet'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-cream-100/70 border border-warmbrown-500/15">
              <span className="text-[11px] font-bold uppercase text-warmbrown-500 block">Email</span>
              <div className="flex items-center gap-1.5 font-semibold text-forest-900">
                <Mail className="w-3.5 h-3.5 text-olive-600 shrink-0" />
                <span className="truncate">{user?.email || 'Not linked'}</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-cream-100/70 border border-warmbrown-500/15">
              <span className="text-[11px] font-bold uppercase text-warmbrown-500 block">Mobile Number</span>
              <div className="flex items-center gap-1.5 font-semibold text-forest-900">
                <Phone className="w-3.5 h-3.5 text-olive-600 shrink-0" />
                <span>{user?.phoneNumber || 'Not linked'}</span>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Password Management */}
      <Card variant="elevated" padding="lg" className="space-y-4">
        <div className="flex items-center gap-2 border-b border-warmbrown-500/15 pb-3">
          <Lock className="w-4 h-4 text-forest-900" />
          <h2 className="font-serif text-xl font-bold text-forest-900">
            {user?.hasPassword ? 'Change Password' : 'Set Account Password'}
          </h2>
        </div>

        <form onSubmit={handlePasswordChange} className="space-y-4">
          {user?.hasPassword && (
            <Input
              label="Current Password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
            />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="New Password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />
            <Input
              label="Confirm New Password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
              error={passwordError}
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSavingPassword}
          >
            {user?.hasPassword ? 'Update Password' : 'Set Password'}
          </Button>
        </form>
      </Card>

      {/* Session Security */}
      <Card variant="bordered" padding="lg" className="space-y-4">
        <div className="flex items-center gap-2 text-forest-900">
          <ShieldCheck className="w-5 h-5 text-olive-600" />
          <h3 className="font-serif text-lg font-bold">Session &amp; Security</h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleLogoutCurrent}
            icon={<LogOut className="w-4 h-4" />}
          >
            Sign Out
          </Button>

          {!showLogoutAllConfirm ? (
            <button
              type="button"
              onClick={() => setShowLogoutAllConfirm(true)}
              className="text-xs font-bold text-cherry-600 hover:underline flex items-center gap-1"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Sign out from all devices</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                isLoading={isRevoking}
                onClick={handleLogoutAllSessions}
                className="bg-cherry-600 hover:bg-cherry-700"
              >
                Confirm Sign Out All
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowLogoutAllConfirm(false)}
              >
                Cancel
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

export default ProfilePage;
