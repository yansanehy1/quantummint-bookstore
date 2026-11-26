import * as React from 'react';
import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Book } from '../types';
import { booksAPI } from '../utils/api';
import { Loader2, ArrowLeft, Play, Clock, BookOpen, Star, Info, Headphones } from 'lucide-react';
import { toast } from 'sonner';

export function BookDetail() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [book, setBook] = useState<Book | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchBook = async () => {
            if (!id) return;
            setLoading(true);
            try {
                const data = await booksAPI.getById(id);
                setBook(data);
            } catch (error) {
                console.error('Failed to fetch book:', error);
                toast.error('Failed to load book details');
            } finally {
                setLoading(false);
            }
        };
        fetchBook();
    }, [id]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <Loader2 className="w-12 h-12 animate-spin text-purple-600" />
            </div>
        );
    }

    if (!book) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen px-4 text-center">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">Book not found</h2>
                <Link to="/marketplace" className="text-purple-600 hover:underline">Return to Marketplace</Link>
            </div>
        );
    }

    const totalMinutes = Math.ceil((book.totalDuration || 0) / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const durationText = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

    return (
        <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 py-8">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Back Button */}
                <Link
                    to="/marketplace"
                    className="inline-flex items-center text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 mb-6 group"
                >
                    <ArrowLeft className="w-5 h-5 mr-2 group-hover:-translate-x-1 transition-transform" />
                    Back to Marketplace
                </Link>

                {/* Book Detail */}
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
                    <div className="grid md:grid-cols-3 gap-8 p-8">
                        {/* Cover Image & Primary Actions */}
                        <div className="md:col-span-1 space-y-6">
                            <div className="relative aspect-[2/3] bg-gradient-to-br from-purple-100 to-pink-100 dark:from-purple-900/20 dark:to-pink-900/20 rounded-2xl shadow-2xl overflow-hidden group">
                                {(() => {
                                    const cover = book.coverUrl || book.coverImage;
                                    if (cover && !cover.startsWith('icon:')) {
                                        return (
                                            <img
                                                src={cover}
                                                alt={book.title}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                            />
                                        );
                                    }
                                    return (
                                        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-amber-50 dark:bg-purple-950/30">
                                            <BookOpen className="w-20 h-20 text-purple-500 dark:text-purple-400 mb-4" />
                                            <span className="text-sm font-semibold text-purple-700 dark:text-purple-300 line-clamp-2">{book.title}</span>
                                        </div>
                                    );
                                })()}
                            </div>

                            <div className="space-y-3">
                                <button 
                                    onClick={() => navigate(`/read/${book.id}`)}
                                    className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white py-4 rounded-xl font-bold text-lg shadow-lg hover:shadow-2xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-300"
                                >
                                    <Play className="w-6 h-6 fill-current" />
                                    Start Learning
                                </button>

                                <button
                                    onClick={() => {
                                        const firstChapterId = book.chapters?.[0]?.id || 'ch-1';
                                        navigate(`/chapter-player?book=${encodeURIComponent(book.id)}&chapter=${encodeURIComponent(firstChapterId)}`);
                                    }}
                                    className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white py-3 rounded-xl font-semibold transition-colors"
                                >
                                    <Headphones className="w-5 h-5" />
                                    Synced STEM Player
                                </button>
                                
                                <button
                                    onClick={() => navigate(`/read/${book.id}`)}
                                    className="w-full flex items-center justify-center gap-2 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white py-3 rounded-xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                                >
                                    Read Sample
                                </button>
                            </div>
                        </div>

                        {/* Book Content & Metadata */}
                        <div className="md:col-span-2 space-y-8">
                            <div>
                                <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-3 tracking-tight">
                                    {book.title}
                                </h1>
                                <p className="text-xl font-medium text-gray-600 dark:text-gray-400">
                                    by <span className="text-purple-600 dark:text-purple-400">{book.author}</span>
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-3">
                                <span className="inline-flex items-center px-4 py-2 bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 rounded-full text-sm font-bold border border-purple-100 dark:border-purple-800">
                                    {book.category || book.genre}
                                </span>
                                <span className="inline-flex items-center px-4 py-2 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full text-sm font-bold border border-blue-100 dark:border-blue-800">
                                    <Clock className="w-4 h-4 mr-2" />
                                    {durationText}
                                </span>
                                <span className="inline-flex items-center px-4 py-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-full text-sm font-bold border border-emerald-100 dark:border-emerald-800">
                                    {book.chapters?.length || 0} Chapters
                                </span>
                            </div>

                            <div className="flex items-center gap-4">
                                <div className="flex items-center bg-amber-50 dark:bg-amber-900/20 px-3 py-1.5 rounded-lg border border-amber-100 dark:border-amber-800">
                                    <Star className="w-5 h-5 text-amber-500 fill-amber-500 mr-1.5" />
                                    <span className="text-lg font-bold text-amber-700 dark:text-amber-400">
                                        {(book.rating || 5.0).toFixed(1)}
                                    </span>
                                </div>
                                <span className="text-gray-500 dark:text-gray-400 font-medium">
                                    (Verified educational resource)
                                </span>
                            </div>

                            <div className="prose dark:prose-invert max-w-none">
                                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                                    <Info className="w-6 h-6 text-purple-500" />
                                    Course Description
                                </h2>
                                <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-lg">
                                    {book.description}
                                </p>
                            </div>

                            {book.chapters && book.chapters.length > 0 && (
                                <div className="space-y-4">
                                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                        <BookOpen className="w-6 h-6 text-pink-500" />
                                        Curriculum Contents
                                    </h2>
                                    <div className="grid gap-3">
                                        {book.chapters.map((chapter, index) => (
                                            <div
                                                key={chapter.id}
                                                onClick={() => navigate(`/chapter-player?book=${encodeURIComponent(book.id)}&chapter=${encodeURIComponent(chapter.id)}`)}
                                                className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-white dark:hover:bg-gray-700 hover:shadow-md transition-all duration-200 group cursor-pointer"
                                            >
                                                <div className="flex items-center gap-4">
                                                    <span className="text-purple-400 dark:text-purple-600 font-black text-lg w-6">
                                                        {index + 1}
                                                    </span>
                                                    <span className="text-gray-900 dark:text-white font-bold group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                                                        {chapter.title}
                                                    </span>
                                                </div>
                                                <div className="flex items-center text-sm font-medium text-gray-500 dark:text-gray-400">
                                                    <Clock className="w-4 h-4 mr-1.5" />
                                                    {Math.ceil((chapter.durationMs || (chapter.duration * 1000) || 0) / 60000)} min
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-900/10 dark:to-pink-900/10 border border-purple-100 dark:border-purple-800/50 rounded-2xl p-6">
                                <h3 className="font-bold text-purple-900 dark:text-purple-200 mb-3 flex items-center gap-2">
                                    <span className="p-1 bg-purple-100 dark:bg-purple-800 rounded-md">🚀</span>
                                    Educational Access Information
                                </h3>
                                <ul className="grid sm:grid-cols-2 gap-3 text-sm text-purple-800 dark:text-purple-300">
                                    <li className="flex items-start gap-2">
                                        <div className="w-1.5 h-1.5 rounded-full bg-purple-400 mt-1.5 shrink-0" />
                                        <span>Pay-As-You-Go: Only pay for the minutes you spend learning.</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <div className="w-1.5 h-1.5 rounded-full bg-purple-400 mt-1.5 shrink-0" />
                                        <span>Interactive Sync: Formulas and visuals sync automatically with audio.</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <div className="w-1.5 h-1.5 rounded-full bg-purple-400 mt-1.5 shrink-0" />
                                        <span>Offline Access: Content is cached for seamless learning anywhere.</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <div className="w-1.5 h-1.5 rounded-full bg-purple-400 mt-1.5 shrink-0" />
                                        <span>Direct Support: Every minute you spend directly supports the educator.</span>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
