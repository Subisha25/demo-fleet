import { useContext } from 'react';
import { CompanyAuthContext } from '@/context/CompanyAuthContext';

export const useCompanyAuth = () => useContext(CompanyAuthContext);
