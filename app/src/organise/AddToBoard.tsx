// A12b for any set of items: pick boards (or make one), add, confirm with a snackbar.
import { useState } from 'react';
import { type Board, addToBoard, createBoard, getItem } from '../db';
import { addShared, sharedBoard } from '../sync/shared';
import { snack } from '../ui/Snackbar';
import { BoardPicker, FieldSheet } from './BoardSheets';
import { plural } from './data';

export function AddToBoard({ itemIds, open, onClose }: { itemIds: string[]; open: number; onClose: () => void }) {
  // `open` counts openings: 0 is closed, and each new value remounts the sheets with fresh state.
  const [newBoard, setNewBoard] = useState(false);
  const added = (boards: Board[]) => {
    for (const b of boards) {
      if (sharedBoard(b.id)) addShared(b.id, itemIds.map(getItem).filter((i) => !!i));
      else addToBoard(b.id, itemIds);
    }
    setNewBoard(false);
    onClose();
    if (boards.length) snack({ text: boards.length === 1 ? `Added to ${boards[0].name}` : `Added to ${plural(boards.length, 'board')}` });
  };
  return (
    <>
      <BoardPicker key={`b${open}`} visible={open > 0 && !newBoard} count={itemIds.length} onClose={onClose} onNew={() => setNewBoard(true)} onDone={added} />
      <FieldSheet
        key={`n${open}`}
        visible={open > 0 && newBoard}
        title="New board"
        label="Board name"
        action="Create"
        onClose={() => { setNewBoard(false); onClose(); }}
        onSubmit={(name) => added([{ id: createBoard(name), name, description: null, created: Date.now(), count: 0, covers: [], cover: null }])}
      />
    </>
  );
}
