process.env.ENABLE_PAYGO = 'false';

jest.mock('uuid', () => ({ v4: jest.fn(() => 'uuid-fixed') }));

jest.mock('../models', () => {
    const mockTx = {
        commit: jest.fn().mockResolvedValue(undefined),
        rollback: jest.fn().mockResolvedValue(undefined),
        LOCK: { UPDATE: 'UPDATE' },
    };
    const localMockTransaction = jest.fn(async (workOrOptions) => {
        if (typeof workOrOptions === 'function') return workOrOptions(mockTx);
        return mockTx;
    });

    return {
        Book: {
            findByPk: jest.fn(),
        },
        User: {
            findByPk: jest.fn(),
            sequelize: {
                transaction: localMockTransaction,
            },
        },
        Purchase: {
            create: jest.fn().mockResolvedValue({ id: 'purchase-1' }),
        },
        Transaction: {
            create: jest.fn().mockResolvedValue({ id: 'tx-1' }),
            findOne: jest.fn(),
            update: jest.fn().mockResolvedValue([1]),
        },
        Wallet: {
            findByPk: jest.fn(),
            findOne: jest.fn(),
        },
        Referral: {
            findOne: jest.fn().mockResolvedValue(null),
        },
        sequelize: {
            transaction: localMockTransaction,
        },
        __mockTx: mockTx,
    };
});

const models = require('../models');
const { Book, User, Transaction, Wallet, sequelize, __mockTx } = models;
const purchaseService = require('../services/purchaseService');
const paymentService = require('../services/paymentService');
const walletService = require('../services/walletService');

beforeEach(() => {
    jest.clearAllMocks();
});

describe('purchaseService', () => {
    it('throws when purchase amount does not match book price', async () => {
        Book.findByPk.mockResolvedValue({ priceSLL: '100', priceUSD: '2.00' });
        User.findByPk.mockResolvedValue({
            usdBalance: '10.00',
            sllBalance: '1000',
            update: jest.fn(),
        });

        await expect(purchaseService.purchaseBook({}, 'user1', 'bookid', 3, 'USD')).rejects.toThrow('Amount does not match book price');
    });

    it('processes purchase with exact price in transaction', async () => {
        const mockUpdate = jest.fn().mockResolvedValue(undefined);
        Book.findByPk.mockResolvedValue({ priceSLL: '100', priceUSD: '2.00' });
        User.findByPk.mockResolvedValue({
            usdBalance: '10.00',
            sllBalance: '1000',
            update: mockUpdate,
        });

        const result = await purchaseService.purchaseBook({}, 'user1', 'bookid', 2.00, 'USD');
        expect(result).toHaveProperty('purchaseId');
        expect(result).toHaveProperty('transactionId');
        expect(mockUpdate).toHaveBeenCalled();
    });
});

describe('paymentService.handleStripeWebhook', () => {
    it('completes deposit transaction and credits wallet when payment_intent.succeeded', async () => {
        const txInstance = {
            id: 'tx1', userId: 'user1', walletId: 'w1',
            amount: '5.00', currency: 'USD', type: 'deposit',
            status: 'processing',
            save: jest.fn().mockResolvedValue(undefined),
        };
        const walletInstance = {
            id: 'w1', availableBalance: '0.00',
            save: jest.fn().mockResolvedValue(undefined),
        };

        Transaction.findOne.mockResolvedValueOnce(txInstance);
        Wallet.findByPk.mockResolvedValueOnce(walletInstance);

        const req = {};
        const event = { type: 'payment_intent.succeeded', data: { object: { metadata: { externalRef: 'ref1' } } } };

        const result = await paymentService.handleStripeWebhook(req, event);

        expect(result).toEqual({ received: true });
        expect(sequelize.transaction).toHaveBeenCalled();
        expect(Transaction.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { externalRef: 'ref1' } }));
        expect(txInstance.status).toBe('completed');
        expect(txInstance.save).toHaveBeenCalledWith(expect.objectContaining({ transaction: __mockTx }));
        expect(Wallet.findByPk).toHaveBeenCalledWith('w1', expect.objectContaining({}));
        expect(parseFloat(walletInstance.availableBalance)).toBeCloseTo(5.00);
        expect(walletInstance.save).toHaveBeenCalledWith(expect.objectContaining({ transaction: __mockTx }));
        expect(__mockTx.commit).toHaveBeenCalled();
    });

    it('marks transaction failed when payment_intent.payment_failed', async () => {
        const req = {};
        const event = { type: 'payment_intent.payment_failed', data: { object: { metadata: { externalRef: 'ref1' } } } };

        const result = await paymentService.handleStripeWebhook(req, event);

        expect(result).toEqual({ received: true });
        expect(Transaction.update).toHaveBeenCalledWith(
            { status: 'failed' },
            { where: { externalRef: 'ref1' } }
        );
    });
});
