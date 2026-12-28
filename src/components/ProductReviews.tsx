import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../api';

type ReviewCustomer = {
  _id: string;
  name?: string;
} | string;

type Review = {
  _id: string;
  product: string;
  customer: ReviewCustomer;
  rating: number;
  title?: string;
  body: string;
  createdAt: string;
};

type ReviewPage = {
  reviews: Review[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  ratingAverage: number;
  reviewCount: number;
};

type ProductReviewsProps = {
  productId: string;
  token: string | null;
  customerId: string | number | null;
  isCustomer: boolean;
  onLoginRequired: () => void;
  onSummaryChange: (productId: string, ratingAverage: number, reviewCount: number) => void;
};

const PAGE_SIZE = 5;
const emptyPage: ReviewPage = {
  reviews: [],
  page: 1,
  limit: PAGE_SIZE,
  total: 0,
  totalPages: 0,
  ratingAverage: 0,
  reviewCount: 0,
};

function customerIdFor(review: Review) {
  return typeof review.customer === 'string'
    ? review.customer
    : review.customer?._id;
}

function customerNameFor(review: Review) {
  return typeof review.customer === 'string'
    ? 'Customer'
    : review.customer?.name || 'Customer';
}

function ProductReviews({
  productId,
  token,
  customerId,
  isCustomer,
  onLoginRequired,
  onSummaryChange,
}: ProductReviewsProps) {
  const [result, setResult] = useState<ReviewPage>(emptyPage);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [mutationError, setMutationError] = useState('');
  const [submissionError, setSubmissionError] = useState('');
  const [success, setSuccess] = useState('');
  const [submissionSuccess, setSubmissionSuccess] = useState('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editingRating, setEditingRating] = useState(5);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingBody, setEditingBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);

  useEffect(() => {
    setEditingReviewId(null);
    setEditingRating(5);
    setEditingTitle('');
    setEditingBody('');
    setMutationError('');
    setSubmissionError('');
    setSuccess('');
    setSubmissionSuccess('');
  }, [customerId, isCustomer, token]);

  useEffect(() => {
    setSubmissionError('');
    setSubmissionSuccess('');
  }, [productId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');

    fetch(`${API_BASE_URL}/api/products/${encodeURIComponent(productId)}/reviews?page=${page}&limit=${PAGE_SIZE}`, {
      signal: controller.signal,
    })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Unable to load product reviews.');
        }
        if (!Array.isArray(data.reviews)) {
          throw new Error('The reviews response was invalid.');
        }
        return data as ReviewPage;
      })
      .then(data => {
        if (page > data.totalPages && page !== Math.max(1, data.totalPages)) {
          setPage(Math.max(1, data.totalPages));
          return;
        }
        setResult(data);
        onSummaryChange(productId, data.ratingAverage, data.reviewCount);
      })
      .catch(fetchError => {
        if (fetchError.name !== 'AbortError') {
          setLoadError(fetchError instanceof Error ? fetchError.message : 'Unable to load product reviews.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [productId, page, refreshKey, onSummaryChange]);

  const refresh = useCallback(() => {
    setRefreshKey(current => current + 1);
  }, []);

  const requireCustomer = () => {
    if (!token || !customerId || !isCustomer) {
      setSubmissionError('Please sign in with a customer account before submitting a review.');
      onLoginRequired();
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmissionError('');
    setMutationError('');
    setSuccess('');
    setSubmissionSuccess('');
    if (!requireCustomer()) return;

    const trimmedBody = body.trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setSubmissionError('Please select a rating between 1 and 5 stars.');
      return;
    }
    if (trimmedBody.length < 10) {
      setSubmissionError('Your review must contain at least 10 characters after trimming spaces.');
      return;
    }
    if (trimmedBody.length > 2000) {
      setSubmissionError('Your review cannot exceed 2,000 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ rating, title, body: trimmedBody }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to submit your review.');

      if (typeof data.ratingAverage === 'number' && typeof data.reviewCount === 'number') {
        onSummaryChange(productId, data.ratingAverage, data.reviewCount);
      }
      setTitle('');
      setBody('');
      setRating(5);
      setSubmissionSuccess(
        data.summaryAvailable === false
          ? `Review submitted successfully. ${data.message || 'The rating summary could not be refreshed yet.'}`
          : 'Review submitted successfully.'
      );
      setPage(1);
      refresh();
    } catch (submitError) {
      setSubmissionError(submitError instanceof Error ? submitError.message : 'Unable to submit your review.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (review: Review) => {
    setEditingReviewId(review._id);
    setEditingRating(review.rating);
    setEditingTitle(review.title || '');
    setEditingBody(review.body);
    setMutationError('');
    setSuccess('');
  };

  const handleEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!requireCustomer() || !editingReviewId) return;

    setBusyReviewId(editingReviewId);
    setMutationError('');
    setSuccess('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/reviews/${encodeURIComponent(editingReviewId)}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          rating: editingRating,
          title: editingTitle,
          body: editingBody,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to update your review.');

      if (typeof data.ratingAverage === 'number' && typeof data.reviewCount === 'number') {
        onSummaryChange(productId, data.ratingAverage, data.reviewCount);
      }
      setEditingReviewId(null);
      setSuccess('Your review was updated.');
      refresh();
    } catch (editError) {
      setMutationError(editError instanceof Error ? editError.message : 'Unable to update your review.');
    } finally {
      setBusyReviewId(null);
    }
  };

  const handleDelete = async (review: Review) => {
    if (!window.confirm('Delete your review for this product?')) return;
    if (!requireCustomer()) return;

    setBusyReviewId(review._id);
    setMutationError('');
    setSuccess('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/reviews/${encodeURIComponent(review._id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to delete your review.');

      if (typeof data.ratingAverage === 'number' && typeof data.reviewCount === 'number') {
        onSummaryChange(productId, data.ratingAverage, data.reviewCount);
      }
      setSuccess('Your review was deleted.');
      refresh();
    } catch (deleteError) {
      setMutationError(deleteError instanceof Error ? deleteError.message : 'Unable to delete your review.');
    } finally {
      setBusyReviewId(null);
    }
  };

  return (
    <section className="product-reviews" aria-labelledby="product-reviews-heading">
      <h3 id="product-reviews-heading">Customer Reviews</h3>
      <p className="product-reviews-summary" aria-live="polite">
        <strong>
          <span
            className="review-summary-stars"
            aria-label={`${result.ratingAverage.toFixed(1)} out of 5 stars`}
          >
            {'★'.repeat(Math.round(result.ratingAverage))}
            {'☆'.repeat(5 - Math.round(result.ratingAverage))}
          </span>
          {result.ratingAverage.toFixed(1)} / 5
        </strong>
        <span>{result.reviewCount} {result.reviewCount === 1 ? 'review' : 'reviews'}</span>
      </p>

      {loadError && (
        <div className="product-review-error" role="alert">
          <p>{loadError}</p>
          <button type="button" className="product-review-secondary-button" onClick={refresh}>
            Try Again
          </button>
        </div>
      )}
      {mutationError && <p className="product-review-error" role="alert">{mutationError}</p>}
      {success && <p className="product-review-success" role="status">{success}</p>}

      {loading ? (
        <p className="product-review-status" role="status">Loading reviews...</p>
      ) : result.reviews.length === 0 ? (
        <p className="product-review-status">No reviews yet. Be the first to review this product.</p>
      ) : (
        <div className="product-review-list">
          {result.reviews.map(review => {
            const isOwner = isCustomer &&
              customerId !== null &&
              String(customerIdFor(review)) === String(customerId);

            return (
              <article className="product-review-item" key={review._id}>
                <div className="product-review-meta">
                  <strong>{customerNameFor(review)}</strong>
                  <span className="review-item-rating">
                    <span aria-label={`${review.rating} out of 5 stars`}>
                      {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                    </span>
                    {review.rating} / 5
                  </span>
                  <time dateTime={review.createdAt}>
                    {new Date(review.createdAt).toLocaleDateString()}
                  </time>
                </div>

                {editingReviewId === review._id && isOwner ? (
                  <form className="product-review-form product-review-edit-form" onSubmit={handleEdit}>
                    <label>
                      Rating
                      <select
                        className="form-control"
                        value={editingRating}
                        onChange={event => setEditingRating(Number(event.target.value))}
                      >
                        {[5, 4, 3, 2, 1].map(value => (
                          <option key={value} value={value}>{value} {value === 1 ? 'star' : 'stars'}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Title (optional)
                      <input
                        className="form-control"
                        maxLength={120}
                        value={editingTitle}
                        onChange={event => setEditingTitle(event.target.value)}
                      />
                    </label>
                    <label>
                      Review
                      <textarea
                        className="form-control"
                        minLength={10}
                        maxLength={2000}
                        required
                        value={editingBody}
                        onChange={event => setEditingBody(event.target.value)}
                      />
                    </label>
                    <div className="product-review-actions">
                      <button className="product-review-button" type="submit" disabled={busyReviewId === review._id}>
                        {busyReviewId === review._id ? 'Saving...' : 'Save Changes'}
                      </button>
                      <button
                        className="product-review-secondary-button"
                        type="button"
                        onClick={() => setEditingReviewId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    {review.title && <h4>{review.title}</h4>}
                    <p className="product-review-body">{review.body}</p>
                    {isOwner && (
                      <div className="product-review-actions">
                        <button
                          type="button"
                          className="product-review-secondary-button"
                          onClick={() => startEditing(review)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="product-review-delete-button"
                          disabled={busyReviewId === review._id}
                          onClick={() => void handleDelete(review)}
                        >
                          {busyReviewId === review._id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

      {result.totalPages > 1 && (
        <nav className="product-review-pagination" aria-label="Review pages">
          <button
            type="button"
            className="product-review-secondary-button"
            disabled={page <= 1 || loading}
            onClick={() => setPage(current => Math.max(1, current - 1))}
          >
            Previous
          </button>
          <span>Page {result.page} of {result.totalPages}</span>
          <button
            type="button"
            className="product-review-secondary-button"
            disabled={page >= result.totalPages || loading}
            onClick={() => setPage(current => Math.min(result.totalPages, current + 1))}
          >
            Next
          </button>
        </nav>
      )}

      <form className="product-review-form" onSubmit={handleSubmit} noValidate>
        <h4>Write a Review</h4>
        {submissionError && (
          <p className="product-review-error" role="alert">{submissionError}</p>
        )}
        {submissionSuccess && (
          <p className="product-review-success" role="status">{submissionSuccess}</p>
        )}
        <label>
          Rating
          <select
            className="form-control"
            value={rating}
            onChange={event => setRating(Number(event.target.value))}
          >
            {[5, 4, 3, 2, 1].map(value => (
              <option key={value} value={value}>{value} {value === 1 ? 'star' : 'stars'}</option>
            ))}
          </select>
        </label>
        <label>
          Title (optional)
          <input
            className="form-control"
            maxLength={120}
            value={title}
            onChange={event => setTitle(event.target.value)}
          />
        </label>
        <label>
          Review
          <textarea
            className="form-control"
            minLength={10}
            maxLength={2000}
            required
            value={body}
            onChange={event => setBody(event.target.value)}
            placeholder="Share your experience (10–2000 characters)"
          />
        </label>
        <button className="product-review-button" type="submit" disabled={submitting}>
          {submitting ? 'Submitting...' : 'Submit Review'}
        </button>
        {!token && (
          <p className="product-review-status">
            Please sign in with a customer account to submit a review.
          </p>
        )}
      </form>
    </section>
  );
}

export default ProductReviews;
