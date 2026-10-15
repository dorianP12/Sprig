export const INITIAL_PANTRY = [
    { id: 1, name: "Eggs", qty: "12", unit: "large"},
    { id: 2, name: "Baby Spinach", qty: "1", unit: "bag"},
    { id:3, name: "Pasta", qty: "2", unit: "boxes"},
];

export const MOCK_RECIPES = [
    { id: 101,
        title: "Spinach & Feta Omelette",
        matchPercentage: 85,
        onHand: ["Eggs", "Baby Spinach"],
        missing: ["Feta Cheese"],
    },
    {
        id: 102,
        title: "Garlic Butter Pasta",
        matchPercentage: 70,
        onHand: ["Pasta"],
        missing: ["Butter", "Garlic"]
    },
];