import React, { useState, useEffect } from 'react';
import { Search, Filter, TrendingUp, Star, BookOpen, Play, Loader2 } from 'lucide-react';
import { booksAPI } from '../utils/api';
import { Book } from '../types/types';

export const Discover: React.FC = () => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [books, setBooks] = useState<Book[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        fetchBooks();
    }, []);

    const fetchBooks = async () => {
        setIsLoading(true);
        try {
            const data = await booksAPI.getAll();
            setBooks(data);
        } catch (error) {
            console.error('Failed to fetch books:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const categories = [
        { id: 'all', name: 'All Categories', count: books.length },
        { id: 'Science', name: 'Science', count: books.filter(b => b.category === 'Science').length },
        { id: 'Mathematics', name: 'Mathematics', count: books.filter(b => b.category === 'Mathematics').length },
        { id: 'Technology', name: 'Technology', count: books.filter(b => b.category === 'Technology').length },
        { id: 'History', name: 'History', count: books.filter(b => b.category === 'History').length },
    ];

    const filteredBooks = books.filter(book => {
        const matchesSearch = book.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            book.author.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesCategory = selectedCategory === 'all' || book.category === selectedCategory;
        return matchesSearch && matchesCategory;
    });

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-screen bg-slate-50">
                <Loader2 className="w-12 h-12 animate-spin text-quantum-600" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 p-6">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-slate-900 mb-2">Discover Amazing Content</h1>
                    <p className="text-slate-600">Explore our collection of books, audiobooks, and video courses</p>
                </div>

                {/* Search Bar */}
                <div className="bg-white rounded-xl shadow-sm p-4 mb-8">
                    <div className="flex gap-4">
                        <div className="flex-1 relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={20} />
                            <input
                                type="text"
                                placeholder="Search for books, topics, or authors..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                            />
                        </div>
                        <button className="flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors">
                            <Filter size={20} />
                            <span>Filters</span>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-12 gap-6">
                    {/* Sidebar Filters */}
                    <div className="col-span-12 lg:col-span-3">
                        <div className="bg-white rounded-xl shadow-sm p-6 sticky top-6">
                            <h3 className="font-semibold text-slate-900 mb-4">Categories</h3>
                            <div className="space-y-2">
                                {categories.map(cat => (
                                    <button
                                        key={cat.id}
                                        onClick={() => setSelectedCategory(cat.id)}
                                        className={`w-full text-left px-4 py-2 rounded-lg transition-colors ${selectedCategory === cat.id
                                                ? 'bg-emerald-50 text-emerald-700 font-medium'
                                                : 'hover:bg-slate-50 text-slate-700'
                                            }`}
                                    >
                                        <div className="flex justify-between items-center">
                                            <span>{cat.name}</span>
                                            <span className="text-xs text-slate-400">{cat.count}</span>
                                        </div>
                                    </button>
                                ))}
                            </div>

                            <div className="mt-8">
                                <h3 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                                    <TrendingUp size={18} className="text-emerald-600" />
                                    Trending Topics
                                </h3>
                                <div className="space-y-3">
                                    {trendingTopics.map(topic => (
                                        <div key={topic.name} className="flex items-center justify-between">
                                            <span className="text-sm text-slate-700">{topic.name}</span>
                                            <span className="text-xs text-slate-400">{topic.books} books</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Main Content */}
                    <div className="col-span-12 lg:col-span-9">
                        {/* Featured Books Section */}
                        <div className="mb-8">
                            <div className="flex items-center gap-2 mb-4">
                                <Star className="text-amber-500" size={24} />
                                <h2 className="text-2xl font-bold text-slate-900">Featured Content</h2>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {filteredBooks.slice(0, 4).map(book => (
                                    <BookCard key={book.id} book={book} />
                                ))}
                            </div>
                        </div>

                        {/* All Books */}
                        <div>
                            <div className="flex items-center gap-2 mb-4">
                                <BookOpen className="text-emerald-600" size={24} />
                                <h2 className="text-2xl font-bold text-slate-900">All Resources</h2>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {filteredBooks.map(book => (
                                    <BookCard key={book.id} book={book} />
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const BookCard: React.FC<{ book: Book }> = ({ book }) => {
    return (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden hover:shadow-md transition-shadow cursor-pointer group">
            <div className="relative aspect-[3/4] overflow-hidden bg-slate-100">
                <img
                    src={book.coverUrl || 'https://picsum.photos/seed/book/300/450'}
                    alt={book.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
            </div>
            <div className="p-4">
                <div className="flex items-center gap-1 mb-2">
                    <BookOpen size={16} className="text-emerald-50" />
                    <span className="text-xs text-slate-500 capitalize">{book.category}</span>
                </div>
                <h3 className="font-semibold text-slate-900 mb-1 line-clamp-2">{book.title}</h3>
                <p className="text-sm text-slate-600 mb-2">{book.author}</p>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                        <Star size={14} className="text-amber-500 fill-amber-500" />
                        <span className="text-sm font-medium text-slate-700">{book.rating || '5.0'}</span>
                    </div>
                    <span className="text-lg font-bold text-emerald-600">Le {book.priceSLL?.toLocaleString() || book.price?.toLocaleString()}</span>
                </div>
            </div>
        </div>
    );
};
