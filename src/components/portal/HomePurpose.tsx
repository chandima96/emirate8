'use client';

import { createContext, useContext, useState } from 'react';

/** Homepage Buy / Rent / All choice, shared by the hero tabs and the “Properties for you” carousel. '' = All. */
const Ctx = createContext({ purpose: '', setPurpose: (_v: string) => {} });

export function HomePurposeProvider({ children }) {
  const [purpose, setPurpose] = useState('');
  return <Ctx.Provider value={{ purpose, setPurpose }}>{children}</Ctx.Provider>;
}

export const useHomePurpose = () => useContext(Ctx);
