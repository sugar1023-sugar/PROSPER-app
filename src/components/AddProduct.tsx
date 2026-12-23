import React, { useState } from 'react';
import { API_BASE_URL } from '../api';
import type { FormEvent } from 'react';
import type { Product } from './Products';

type AddProductProps = {
  token: string;
  onProductAdded: (product: Product) => void;
};

function AddProduct({ token, onProductAdded }: AddProductProps) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [rating, setRating] = useState('4.5');
  const [category, setCategory] = useState('Smartphones');
  const [image, setImage] = useState('');
  const [description, setDescription] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [sizesInput, setSizesInput] = useState('');
  const [colorsInput, setColorsInput] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name, price: Number(price), rating: Number(rating), category, image, description,
          subcategory,
          sizes: sizesInput.split(',').map(value => value.trim()).filter(Boolean),
          colors: colorsInput.split(',').map(value => value.trim()).filter(Boolean),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not add product.');

      onProductAdded(data);
      setName(''); setPrice(''); setRating('4.5'); setCategory('Smartphones');
      setImage(''); setDescription('');
      setSubcategory(''); setSizesInput(''); setColorsInput('');
      setMessage('Product added successfully!');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="container my-5">
      <div className="card shadow-sm border-0 p-4">
        <h2 className="mb-3">Add a New Product</h2>
        <form onSubmit={handleSubmit}>
          <input className="form-control mb-3" placeholder="Product name" value={name}
            onChange={(e) => setName(e.target.value)} required />
          <input className="form-control mb-3" type="number" placeholder="Price" value={price}
            onChange={(e) => setPrice(e.target.value)} min="1" required />
          <input className="form-control mb-3" type="number" placeholder="Rating (0–5)" value={rating}
            onChange={(e) => setRating(e.target.value)} min="0" max="5" step="0.1" required />
          <select className="form-select mb-3" value={category}
            onChange={(e) => setCategory(e.target.value)}>
            <option>Smartphones</option><option>Computers</option>
            <option>Audio Devices</option><option>Entertainment</option>
            <option>Clothing</option>
          </select>
          {category === 'Clothing' && (
            <>
              <input className="form-control mb-3" placeholder="Subcategory (e.g. Men's Wear, Shoes)"
                value={subcategory} onChange={(e) => setSubcategory(e.target.value)} required />
              <input className="form-control mb-3" placeholder="Available sizes (e.g. S, M, L, XL)"
                value={sizesInput} onChange={(e) => setSizesInput(e.target.value)} required />
              <input className="form-control mb-3" placeholder="Available colours (e.g. Black, White, Blue)"
                value={colorsInput} onChange={(e) => setColorsInput(e.target.value)} required />
            </>
          )}
          <input className="form-control mb-3" placeholder="Product image URL" value={image}
            onChange={(e) => setImage(e.target.value)} required />
          <textarea className="form-control mb-3" placeholder="Product description" value={description}
            onChange={(e) => setDescription(e.target.value)} required />
          <button className="btn btn-dark" type="submit" disabled={loading}>
            {loading ? 'Adding...' : 'Add Product'}
          </button>
        </form>
        {message && <p className="mt-3 mb-0">{message}</p>}
      </div>
    </section>
  );
}
export default AddProduct;
