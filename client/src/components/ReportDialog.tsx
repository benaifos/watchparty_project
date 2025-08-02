import React, { useState } from 'react';
import './ReportDialog.css';

interface ReportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  reportedUsername: string;
  reportedIdentity: string;
  roomId: number;
  onSubmitReport: (data: {
    category: string;
    reason: string;
    evidence: string;
  }) => void;
}

const REPORT_CATEGORIES = [
  { value: 'harassment', label: 'Harcèlement', description: 'Comportement abusif ou menaçant' },
  { value: 'spam', label: 'Spam', description: 'Messages répétitifs ou non pertinents' },
  { value: 'inappropriate_content', label: 'Contenu inapproprié', description: 'Contenu offensant ou non autorisé' },
  { value: 'cheating', label: 'Triche', description: 'Utilisation de logiciels tiers ou exploits' },
  { value: 'other', label: 'Autre', description: 'Autre violation des règles' },
];

export const ReportDialog: React.FC<ReportDialogProps> = ({
  isOpen,
  onClose,
  reportedUsername,
  reportedIdentity,
  roomId,
  onSubmitReport
}) => {
  const [category, setCategory] = useState('');
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!category || !reason.trim()) {
      return;
    }

    setIsSubmitting(true);
    
    try {
      await onSubmitReport({
        category,
        reason: reason.trim(),
        evidence: evidence.trim()
      });
      
      // Reset form
      setCategory('');
      setReason('');
      setEvidence('');
      onClose();
    } catch (error) {
      console.error('Error submitting report:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setCategory('');
    setReason('');
    setEvidence('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="report-dialog-overlay">
      <div className="report-dialog">
        <div className="report-dialog-header">
          <h3>Signaler un utilisateur</h3>
          <button className="close-btn" onClick={handleClose} type="button">
            ×
          </button>
        </div>

        <div className="report-dialog-content">
          <div className="reported-user-info">
            <span className="reported-label">Utilisateur signalé :</span>
            <span className="reported-username">{reportedUsername}</span>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="category">Catégorie *</label>
              <div className="category-options">
                {REPORT_CATEGORIES.map((cat) => (
                  <label key={cat.value} className="category-option">
                    <input
                      type="radio"
                      name="category"
                      value={cat.value}
                      checked={category === cat.value}
                      onChange={(e) => setCategory(e.target.value)}
                    />
                    <div className="category-content">
                      <div className="category-label">{cat.label}</div>
                      <div className="category-description">{cat.description}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="reason">Raison détaillée *</label>
              <textarea
                id="reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Décrivez la situation et pourquoi vous signalez cet utilisateur..."
                required
                maxLength={500}
                rows={4}
              />
              <div className="char-count">{reason.length}/500</div>
            </div>

            <div className="form-group">
              <label htmlFor="evidence">Preuves supplémentaires (optionnel)</label>
              <textarea
                id="evidence"
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                placeholder="Messages spécifiques, horodatage, ou autres détails..."
                maxLength={300}
                rows={3}
              />
              <div className="char-count">{evidence.length}/300</div>
            </div>

            <div className="report-warning">
              ⚠️ Les faux signalements peuvent entraîner des sanctions. 
              Assurez-vous que votre signalement est justifié.
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleClose}
                disabled={isSubmitting}
              >
                Annuler
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                disabled={!category || !reason.trim() || isSubmitting}
              >
                {isSubmitting ? 'Envoi...' : 'Signaler'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ReportDialog;