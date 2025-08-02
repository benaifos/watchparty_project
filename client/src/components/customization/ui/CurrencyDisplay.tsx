import React from 'react';
import './CurrencyDisplay.css';

interface CurrencyDisplayProps {
  currency: number;
  cap: number;
}

export const CurrencyDisplay: React.FC<CurrencyDisplayProps> = ({ currency, cap }) => {
  const percentage = Math.min((currency / cap) * 100, 100);
  
  return (
    <div className="currency-display">
      <div className="currency-icon">💰</div>
      <div className="currency-info">
        <div className="currency-amount">
          {(currency ?? 0).toLocaleString()} WatchCoins
        </div>
        <div className="currency-bar">
          <div 
            className="currency-fill" 
            style={{ width: `${percentage}%` }}
          />
        </div>
        <div className="currency-cap">
          Max: {cap.toLocaleString()}
        </div>
      </div>
    </div>
  );
};