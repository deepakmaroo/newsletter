import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { Eye, FilePlus2, Pencil, Trash2 } from 'lucide-react';
import {
  deleteEmailTemplate,
  fetchEmailTemplates,
  previewEmailTemplate
} from '../utils/api';

const EmailTemplatesPanel = ({ token, onUse, onEdit, onCreate }) => {
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState(null);
  const [previewWidth, setPreviewWidth] = useState(600);
  const { data: templates = [], isLoading } = useQuery(
    ['email-templates', token],
    () => fetchEmailTemplates(token)
  );
  const deleteMutation = useMutation(id => deleteEmailTemplate(id, token), {
    onSuccess: () => {
      queryClient.invalidateQueries(['email-templates', token]);
      toast.success('Template deleted');
    },
    onError: () => toast.error('Failed to delete template')
  });
  const previewMutation = useMutation(data => previewEmailTemplate(data, token), {
    onSuccess: html => setPreview(html),
    onError: () => toast.error('Failed to generate template preview')
  });

  const handlePreview = template => {
    setPreview(null);
    setPreviewWidth(600);
    previewMutation.mutate({
      title: template.title,
      content: template.content,
      branding: template.branding
    });
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-bold">Reusable email templates</h2>
          <p className="text-sm text-gray-600">Save campaign layouts and brand styling for later.</p>
        </div>
        <button className="btn-primary flex items-center gap-2" onClick={onCreate}>
          <FilePlus2 className="h-4 w-4" /> Create template
        </button>
      </div>

      {isLoading ? <p>Loading templates...</p> : templates.length === 0 ? (
        <p className="text-gray-600">No saved templates yet. Create one to reuse its content and branding.</p>
      ) : (
        <div className="divide-y">
          {templates.map(template => (
            <div key={template.id || template._id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div>
                <h3 className="font-semibold">{template.name}</h3>
                <p className="text-sm text-gray-600">{template.title || 'No default subject'}</p>
                <div className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                  <span className="inline-block h-4 w-4 rounded border" style={{ backgroundColor: template.branding?.primaryColor || '#3182ce' }} />
                  <span>{template.branding?.primaryColor || '#3182ce'}</span>
                  {template.branding?.logoUrl && <span>Logo included</span>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary" onClick={() => onUse(template)}>Use template</button>
                <button className="btn-secondary flex items-center gap-1" onClick={() => handlePreview(template)}>
                  <Eye className="h-4 w-4" /> Preview
                </button>
                <button className="btn-secondary flex items-center gap-1" onClick={() => onEdit(template)}>
                  <Pencil className="h-4 w-4" /> Edit
                </button>
                <button
                  className="btn-danger flex items-center gap-1"
                  onClick={() => {
                    if (window.confirm(`Delete "${template.name}"? Existing campaigns will not be changed.`)) {
                      deleteMutation.mutate(template.id || template._id);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(preview || previewMutation.isLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[95vh] overflow-auto p-4">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="text-lg font-semibold">Email preview</h3>
              <div className="flex gap-2">
                <button className={previewWidth === 600 ? 'btn-primary' : 'btn-secondary'} onClick={() => setPreviewWidth(600)}>Desktop</button>
                <button className={previewWidth === 375 ? 'btn-primary' : 'btn-secondary'} onClick={() => setPreviewWidth(375)}>Mobile</button>
                <button className="btn-secondary" onClick={() => setPreview(null)}>Close</button>
              </div>
            </div>
            {previewMutation.isLoading ? <p>Building preview...</p> : (
              <iframe
                title="Rendered email template preview"
                sandbox=""
                srcDoc={preview}
                className="mx-auto block border border-gray-300 bg-white"
                style={{ width: `${previewWidth}px`, maxWidth: '100%', height: '70vh' }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default EmailTemplatesPanel;
