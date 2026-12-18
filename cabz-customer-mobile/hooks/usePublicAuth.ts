import { useContext } from 'react';
import { PublicAuthContext } from '@/context/PublicAuthContext';

export const usePublicAuth = () => useContext(PublicAuthContext);
