/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'edt-rule',short:'EDT Rule',title:`The single-threaded Swing rule and the Event Dispatch Thread`,
 body:[
  `Swing is intentionally single-threaded: once a component is constructed or realized, all reads and mutations of Swing components and their models must happen on one dedicated thread called the Event Dispatch Thread ([[AWT-EventQueue-0]]). Every mouse click, keystroke, layout calculation, model listener callback, and [[paintComponent]] call is serialized through this single event loop.`,
  `The JDK designers chose thread confinement instead of per-method synchronization because fine-grained locking in a parent-child UI tree causes severe lock-ordering deadlocks (top-down from the app vs bottom-up from AWT events) and penalizes painting throughput. Violating the rule does not throw a compiler error; instead it produces intermittent race conditions: missing repaints, garbled tables, [[ArrayIndexOutOfBoundsException]] inside UI delegates, or frozen frames.`],
 analogy:`Think of a single air-traffic controller handling one runway: planes land and depart smoothly in order, but if a pilot drives onto the tarmac without clearance—or parks on the runway for five minutes—the whole airport locks up.`,
 codes:[
  {file:'Instead of: constructing and showing Swing UI directly on main()',lang:'java',code:`public static void main(String[] args) {
    JFrame frame = new JFrame("OrderDesk");
    frame.add(new JLabel("Ready"));
    frame.pack();
    frame.setVisible(true); // runs on thread 'main', racing with AWT-EventQueue-0
}`},
  {file:'Try: bootstrapping the entire UI on the EDT via EventQueue.invokeLater',lang:'java',code:`public static void main(String[] args) {
    EventQueue.invokeLater(() -> {
        JFrame frame = new JFrame("OrderDesk");
        frame.setDefaultCloseOperation(WindowConstants.DISPOSE_ON_CLOSE);
        frame.add(new JLabel("Ready"));
        frame.pack();
        frame.setVisible(true); // safely created and realized on AWT-EventQueue-0
    });
}`}],
 say:`Swing uses thread confinement rather than locks: every component and model touch belongs on the Event Dispatch Thread, and blocking work must stay off it so input and painting stay responsive.`},

{id:'invoke-later',short:'invokeLater / Wait',title:`Marshaling onto the EDT: invokeLater vs invokeAndWait`,
 body:[
  `When a background thread finishes work and needs to update a label, progress bar, or [[TableModel]], it posts a [[Runnable]] to the AWT event queue using [[EventQueue.invokeLater]] (or [[SwingUtilities.invokeLater]], which delegates directly to it). [[invokeLater]] appends the task to the FIFO event queue and returns immediately without blocking the caller, keeping producers decoupled from UI frame times.`,
  `[[EventQueue.invokeAndWait]] also runs the task on the EDT, but blocks the calling background thread until the runnable finishes—useful only when a worker genuinely needs a synchronous user answer (such as a confirmation dialog) before continuing. Never call [[invokeAndWait]] from the EDT itself (it throws [[java.lang.Error]]), and never call it while holding a lock that the EDT might acquire, or both threads deadlock permanently.`],
 analogy:`invokeLater is dropping a memo in the controller's inbox and walking away; invokeAndWait is standing at the doorway waiting for a signed reply—which deadlocks immediately if you are the controller talking to yourself.`,
 codes:[
  {file:'Instead of: calling invokeAndWait carelessly or mutating UI off-EDT',lang:'java',code:`synchronized (bookLock) {
    // Dangerous: if EDT needs bookLock to paint or handle a click, instant deadlock!
    EventQueue.invokeAndWait(() -> statusLabel.setText("Synced " + count));
}`},
  {file:'Try: capturing an immutable value, releasing locks, and using invokeLater',lang:'java',code:`final String message;
synchronized (bookLock) {
    message = "Synced " + count;
}
EventQueue.invokeLater(() -> statusLabel.setText(message));`}],
 say:`I default to EventQueue.invokeLater with immutable snapshots after releasing locks, and reserve invokeAndWait strictly for rare off-EDT synchronous prompts—never from the EDT itself.`},

{id:'swing-worker',short:'SwingWorker',title:`Offloading work with SwingWorker: doInBackground, publish/process, done`,
 body:[
  `[[SwingWorker<T, V>]] is Swing's structured bridge between background execution and the EDT. You implement [[doInBackground()]] to run blocking I/O or heavy CPU work on a bounded worker pool and return final result type [[T]]. While working, you call [[publish(V...)]] to stream interim chunks; SwingWorker buffers and coalesces them before invoking [[process(List<V>)]] on the EDT so hundreds of updates do not flood the event queue.`,
  `Once [[doInBackground()]] completes, [[done()]] runs automatically on the EDT to re-enable buttons, hide spinners, and inspect the outcome via [[get()]]. Because [[SwingWorker]] instances are single-use (like [[FutureTask]]), create a fresh instance per user action rather than attempting to call [[execute()]] twice.`],
 analogy:`Like a restaurant kitchen ticket: the waiter (EDT) hands the order to the chef (doInBackground), the pass delivers plated courses in batches (publish/process), and the waiter brings the final bill once cooking ends (done).`,
 codes:[
  {file:'Instead of: querying the database inside an ActionListener',lang:'java',code:`loadBtn.addActionListener(e -> {
    List<Order> rows = orderDao.fetchAll(); // blocks EDT for 3 seconds!
    tableModel.setOrders(rows);
});`},
  {file:'Try: streaming rows safely via SwingWorker<Integer, Order>',lang:'java',code:`new SwingWorker<Integer, Order>() {
    @Override protected Integer doInBackground() throws Exception {
        int total = 0;
        for (Order o : orderDao.streamAll()) {
            publish(o);
            total++;
        }
        return total;
    }
    @Override protected void process(List<Order> chunks) {
        tableModel.addAll(chunks); // runs coalesced on EDT
    }
    @Override protected void done() {
        loadBtn.setEnabled(true);
    }
}.execute();`}],
 say:`SwingWorker keeps blocking work in doInBackground, coalesces incremental UI updates through publish and process on the EDT, and finishes cleanly in done.`},

{id:'worker-cancel',short:'Cancel & Errors',title:`SwingWorker cancellation, interruption, and surfacing exceptions`,
 body:[
  `Two production bugs plague [[SwingWorker]] code: uncancellable loops and silently swallowed failures. Calling [[worker.cancel(true)]] sets the cancelled flag and interrupts the worker thread, but Java interruption is cooperative—if [[doInBackground()]] never checks [[isCancelled()]] or catches and ignores [[InterruptedException]], the query keeps burning CPU and database connections long after the user clicked Cancel.`,
  `Equally dangerous is omitting [[get()]] inside [[done()]]. Because [[SwingWorker]] wraps [[doInBackground()]] in a [[FutureTask]], any thrown exception is captured silently until [[get()]] rethrows it inside an [[ExecutionException]]. Always guard [[done()]] with an [[isCancelled()]] check first (calling [[get()]] on a cancelled worker throws [[CancellationException]]) and then call [[get()]] in a try/catch block to log or display [[ex.getCause()]].`],
 analogy:`Cancelling a SwingWorker is flipping a stop sign for a runner: if the runner never looks up, they keep sprinting. Calling get() in done() is opening the sealed envelope to see if the delivery succeeded or failed.`,
 codes:[
  {file:'Instead of: ignoring cancellation and never calling get() in done()',lang:'java',code:`@Override protected List<Order> doInBackground() throws Exception {
    return dao.fetchSlowQuery(); // ignores cancel(true)
}
@Override protected void done() {
    spinner.setVisible(false); // IOException in doInBackground vanishes silently!
}`},
  {file:'Try: cooperative cancellation checks and explicit get() handling',lang:'java',code:`@Override protected Integer doInBackground() throws Exception {
    int count = 0;
    while (!isCancelled() && cursor.hasNext()) {
        publish(cursor.next());
        count++;
    }
    return count;
}
@Override protected void done() {
    spinner.setVisible(false);
    if (isCancelled()) { status.setText("Cancelled"); return; }
    try { status.setText("Loaded " + get()); }
    catch (ExecutionException ex) { showError(ex.getCause()); }
    catch (InterruptedException ex) { Thread.currentThread().interrupt(); }
}`}],
 say:`I make SwingWorkers cooperatively cancellable with isCancelled() checks and always call get() in done() after checking isCancelled() so background exceptions never disappear.`},

{id:'mvc-models',short:'Model-Delegate MVC',title:`Separating state from widgets: TableModel, ListModel, and Document`,
 body:[
  `Swing follows a Model-Delegate (separable MVC) architecture where the UI widget ([[JTable]], [[JList]], [[JTextField]]) delegates look-and-feel painting and input to a [[ComponentUI]] delegate while reading state from a dedicated model ([[TableModel]], [[ListModel]], [[Document]]). Multiple views can share one model, and business logic can inspect or test the model without spinning up native windows.`,
  `Granular change notifications are critical for performance and UX. In an [[AbstractTableModel]], firing [[fireTableRowsInserted]], [[fireTableRowsUpdated]], or [[fireTableCellUpdated]] lets [[JTable]] repaint only affected rows while preserving selection and open editors. Reaching for [[fireTableDataChanged()]] on every tick wipes selection, cancels active edits, and forces a full re-sort.`],
 analogy:`A model is the airport departure board database; the JTable is just one TV screen mounted in the terminal. Updating one gate should flash one line, not reboot every monitor in the building.`,
 codes:[
  {file:'Instead of: calling fireTableDataChanged() on a single cell update',lang:'java',code:`public void updatePrice(int row, BigDecimal price) {
    orders.get(row).setPrice(price);
    fireTableDataChanged(); // wipes selection, cancels active editor, re-sorts all rows
}`},
  {file:'Try: firing targeted cell/row notifications from AbstractTableModel',lang:'java',code:`public void updatePrice(int row, BigDecimal price) {
    Order old = orders.get(row);
    orders.set(row, old.withPrice(price));
    fireTableCellUpdated(row, COL_PRICE); // repaints one cell, preserves selection
}`}],
 say:`Swing's Model-Delegate split keeps state in TableModel, ListModel, and Document; firing fine-grained events like fireTableCellUpdated preserves selection, active editors, and sort performance.`},

{id:'jtable-render',short:'Renderers & Editors',title:`JTable rubber-stamp renderers and cell editors`,
 body:[
  `A [[JTable]] with 50,000 rows does not instantiate 50,000 [[JLabel]] components. Instead, it uses the Flyweight ("rubber stamp") pattern: for each visible cell during painting, [[JTable]] calls [[TableCellRenderer.getTableCellRendererComponent(...)]], moves that single shared component to the cell bounds, paints it, and moves on to the next cell. Because the same [[JLabel]] is reused across cells, any color, font, icon, or alignment you mutate in one branch must be explicitly reset in the opposite branch.`,
  `Editing uses a separate [[TableCellEditor]] (commonly [[DefaultCellEditor]] wrapping a [[JTextField]], [[JCheckBox]], or [[JComboBox]]) that is actually added to the table as a live child component only while a cell is actively edited. When the user commits, the editor validates input in [[stopCellEditing()]] and writes the result back through [[TableModel.setValueAt]].`],
 analogy:`A TableCellRenderer is a rubber stamp inked fresh for each box on a form—if you dip it in red ink for one negative number and forget to switch back to black, every box after it stamps red too.`,
 codes:[
  {file:'Instead of: mutating renderer state without an else reset',lang:'java',code:`@Override public Component getTableCellRendererComponent(
        JTable t, Object val, boolean sel, boolean foc, int r, int c) {
    super.getTableCellRendererComponent(t, val, sel, foc, r, c);
    if (((BigDecimal) val).signum() < 0) {
        setForeground(Color.RED); // bleeds into subsequent positive cells!
    }
    return this;
}`},
  {file:'Try: explicitly resetting foreground and font on every cell',lang:'java',code:`@Override public Component getTableCellRendererComponent(
        JTable t, Object val, boolean sel, boolean foc, int r, int c) {
    super.getTableCellRendererComponent(t, val, sel, foc, r, c);
    boolean negative = ((BigDecimal) val).signum() < 0;
    setHorizontalAlignment(SwingConstants.RIGHT);
    setForeground(sel ? t.getSelectionForeground() : (negative ? LOSS_RED : t.getForeground()));
    setFont(negative ? boldFont : plainFont);
    return this;
}`}],
 say:`JTable renderers are reused flyweight rubber stamps, so I never allocate components inside getTableCellRendererComponent and I always reset every modified visual attribute on every branch.`},

{id:'jtable-sorter',short:'RowSorter Indexes',title:`Sorting and filtering JTable with RowSorter and index conversion`,
 body:[
  `Calling [[table.setAutoCreateRowSorter(true)]] or attaching a [[TableRowSorter<M>]] lets users click column headers to sort and apply [[RowFilter]] predicates without touching the underlying [[TableModel]] list. To make that possible, [[JTable]] separates two coordinate systems: view indices (what the user currently sees on screen) and model indices (where the row lives in the [[TableModel]]).`,
  `Whenever application code reads [[table.getSelectedRow()]] or [[table.getSelectedRows()]] and wants to fetch or delete the underlying domain object, it must translate via [[table.convertRowIndexToModel(viewRow)]] (after checking [[viewRow >= 0]]). The same rule applies to dragged columns via [[convertColumnIndexToModel]], and in reverse via [[convertRowIndexToView]] when programmatically selecting a newly inserted model row.`],
 analogy:`View indices are the page numbers in a filtered, alphabetized print-out; model indices are the permanent primary keys in the ledger. Deleting ledger entry #0 because the user clicked top-of-page #0 destroys the wrong record.`,
 codes:[
  {file:'Instead of: indexing TableModel directly with getSelectedRow()',lang:'java',code:`int row = table.getSelectedRow();
if (row >= 0) {
    Order order = model.getOrderAt(row); // WRONG when table is sorted or filtered!
    orderService.cancel(order.id());
}`},
  {file:'Try: translating view index to model index first',lang:'java',code:`int viewRow = table.getSelectedRow();
if (viewRow >= 0) {
    int modelRow = table.convertRowIndexToModel(viewRow);
    Order order = model.getOrderAt(modelRow); // always matches the clicked row
    orderService.cancel(order.id());
}`}],
 say:`RowSorter decouples view rows from model rows without mutating the model, so any code bridging JTable selection to TableModel must convert via convertRowIndexToModel.`},

{id:'layouts',short:'Layout Managers',title:`BorderLayout, GridBagLayout, and MigLayout without pixel math`,
 body:[
  `Hard-coding [[setLayout(null)]] and [[setBounds(x, y, w, h)]] breaks as soon as a user runs on a HiDPI display, switches fonts, resizes the window, or changes the Look and Feel. Swing layout managers negotiate sizes dynamically using each component's [[preferredSize]], [[minimumSize]], and [[maximumSize]]: [[BorderLayout]] handles five-region outer frames (toolbar [[NORTH]], status [[SOUTH]], main table [[CENTER]]), [[GridBagLayout]] handles complex built-in grid forms with [[weightx]]/[[weighty]] and [[fill]], and third-party [[MigLayout]] expresses crisp, maintainable form constraints in concise strings.`,
  `Two lifecycle rules keep layouts predictable: call [[frame.pack()]] instead of guessing hard-coded frame dimensions so every container computes its natural size, and whenever you add, remove, or resize components in an already-visible container, call [[container.revalidate()]] followed by [[container.repaint()]]. Calling [[repaint()]] alone skips layout invalidation, leaving newly added children at [[0x0]] bounds.`],
 analogy:`Layout managers are responsive architectural blueprints with elastic walls; null layout is gluing furniture to exact millimeter coordinates that collide the moment someone uses a larger font.`,
 codes:[
  {file:'Instead of: null layout or repaint() without revalidate()',lang:'java',code:`chipBar.add(new JLabel("STATUS: OPEN"));
chipBar.repaint(); // new label still has 0x0 bounds until manual window resize!`},
  {file:'Try: BorderLayout/GridBagLayout plus revalidate() and repaint()',lang:'java',code:`JPanel root = new JPanel(new BorderLayout(8, 8));
root.add(chipBar, BorderLayout.NORTH);
root.add(new JScrollPane(orderTable), BorderLayout.CENTER);
chipBar.add(new JLabel("STATUS: OPEN"));
chipBar.revalidate(); // schedules layout pass on EDT
chipBar.repaint();    // schedules visual redraw of updated bounds`}],
 say:`I compose layouts with BorderLayout, GridBagLayout, or MigLayout, size frames with pack(), and always pair revalidate() with repaint() after mutating a visible component hierarchy.`},

{id:'painting',short:'Painting Pipeline',title:`paintComponent, RepaintManager, dirty regions, and double buffering`,
 body:[
  `In Swing, [[JComponent.paint(Graphics g)]] orchestrates three hooks in strict order: [[paintComponent(g)]], [[paintBorder(g)]], and [[paintChildren(g)]], all backed by [[RepaintManager]]'s automatic off-screen double buffering. Custom drawing should almost always override [[paintComponent(Graphics g)]]—never [[paint(g)]]—and begin with [[super.paintComponent(g)]] so the Look-and-Feel UI delegate clears the opaque background properly and avoids ghost trails.`,
  `[[RepaintManager]] coalesces overlapping [[repaint()]] calls within a frame into minimal dirty rectangles, draws into a single back buffer, and blits the result to screen without flicker. For high-frequency charts or indicators, pass tight bounds [[repaint(x, y, w, h)]] and create a scratch copy via [[Graphics2D g2 = (Graphics2D) g.create()]] with [[g2.dispose()]] in a [[finally]] block so stroke, transform, and antialiasing changes never leak to borders or sibling components.`],
 analogy:`RepaintManager is a stage crew painting only the changed square of scenery backstage (double buffer) and sliding it smoothly into view, while super.paintComponent wipes the canvas clean before you paint.`,
 codes:[
  {file:'Instead of: omitting super.paintComponent and mutating the shared Graphics',lang:'java',code:`@Override protected void paintComponent(Graphics g) {
    Graphics2D g2 = (Graphics2D) g;
    g2.setStroke(new BasicStroke(2f)); // leaks stroke to paintBorder/children!
    g2.drawPolyline(xs, ys, n);        // old pixels remain smeared behind it!
}`},
  {file:'Try: super.paintComponent, a disposed Graphics2D copy, and dirty bounds',lang:'java',code:`@Override protected void paintComponent(Graphics g) {
    super.paintComponent(g);
    Graphics2D g2 = (Graphics2D) g.create();
    try {
        g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g2.setStroke(new BasicStroke(2f));
        g2.drawPolyline(xs, ys, n);
    } finally {
        g2.dispose();
    }
}`}],
 say:`I override paintComponent, call super.paintComponent first, isolate Graphics2D state with create/dispose, and pass dirty rectangles to repaint() so RepaintManager's double buffer does minimal work.`},

{id:'timers',short:'Swing vs Util Timer',title:`Periodic UI work: javax.swing.Timer vs java.util.Timer`,
 body:[
  `Java has two timer classes with nearly identical names and opposite threading semantics. [[javax.swing.Timer]] uses a single shared daemon thread to track elapsed time, then posts [[ActionEvent]] notifications onto the Event Dispatch Thread—making it safe to update labels, toggle animations, or launch a [[SwingWorker]] directly inside its listener. By default [[setCoalesce(true)]] collapses missed ticks during a temporary pause so the event queue never floods.`,
  `By contrast, [[java.util.Timer]] (and [[ScheduledExecutorService]]) execute tasks on background threads; mutating Swing components inside a [[TimerTask]] violates the EDT rule and causes subtle corruption. Remember also to call [[swingTimer.stop()]] when its owning panel or dialog closes, because a running [[javax.swing.Timer]] keeps a strong reference to its [[ActionListener]] (and thus the closed window) in the global timer queue.`],
 analogy:`javax.swing.Timer taps the EDT on the shoulder at regular intervals; java.util.Timer walks in from a side room and rearranges furniture while the EDT is mid-paint.`,
 codes:[
  {file:'Instead of: mutating Swing components from java.util.Timer',lang:'java',code:`new java.util.Timer(true).scheduleAtFixedRate(new TimerTask() {
    @Override public void run() {
        clockLabel.setText(Instant.now().toString()); // OFF-EDT VIOLATION!
    }
}, 0, 1000);`},
  {file:'Try: javax.swing.Timer firing directly on the EDT, stopped on close',lang:'java',code:`javax.swing.Timer clockTimer = new javax.swing.Timer(1000, e ->
    clockLabel.setText(LocalTime.now().truncatedTo(ChronoUnit.SECONDS).toString())
);
clockTimer.setCoalesce(true);
clockTimer.start(); // call clockTimer.stop() in windowClosed()`}],
 say:`I use javax.swing.Timer with coalescing for lightweight periodic EDT updates and stop it on window close; background schedulers never touch Swing widgets without invokeLater.`},

{id:'listener-leaks',short:'Listener Leaks',title:`Preventing memory leaks from long-lived models and listeners`,
 body:[
  `The classic Swing memory leak happens when a short-lived view (a modal or non-modal [[JDialog]], tabbed panel, or popup) registers a listener—an anonymous inner class, lambda capturing [[this]], or [[javax.swing.Timer]]—on a long-lived singleton such as an application [[PropertyChangeSupport]], event bus, or shared [[TableModel]]. Because the listener points back to the dialog and the singleton holds a strong reference to the listener, closing the dialog never frees its component tree or backing buffers.`,
  `Preventing leaks requires lifecycle discipline: set [[DISPOSE_ON_CLOSE]], explicitly remove every listener and stop every timer in [[WindowListener.windowClosed]] (or [[HierarchyListener]] / [[removeNotify]] for panels), and use [[WeakReference]]-backed listener wrappers on shared buses as a defensive backstop—keeping a strong reference to the real listener on the view itself so it is not prematurely collected while open.`],
 analogy:`Closing a dialog without unregistering its listener is like moving out of an apartment without cancelling magazine subscriptions—the publisher keeps a permanent folder with your name and full house blueprint forever.`,
 codes:[
  {file:'Instead of: registering a listener on a singleton bus with no cleanup',lang:'java',code:`public OrderDetailDialog(MarketBus bus, Order order) {
    bus.addPropertyChangeListener(evt -> priceLabel.setText(evt.getNewValue().toString()));
    // Even after dispose(), MarketBus still strongly retains this dialog!
}`},
  {file:'Try: storing the listener reference and removing it on windowClosed()',lang:'java',code:`public OrderDetailDialog(MarketBus bus, Order order) {
    setDefaultCloseOperation(DISPOSE_ON_CLOSE);
    PropertyChangeListener listener = evt -> priceLabel.setText(evt.getNewValue().toString());
    bus.addPropertyChangeListener(listener);
    addWindowListener(new WindowAdapter() {
        @Override public void windowClosed(WindowEvent e) {
            bus.removePropertyChangeListener(listener);
        }
    });
}`}],
 say:`Whenever a short-lived Swing dialog subscribes to a long-lived model or bus, I detach listeners and stop timers in windowClosed() and optionally guard buses with weak-listener wrappers.`},

{id:'edt-diagnostics',short:'Diagnosing Freezes',title:`Catching EDT freezes and violations with thread dumps and RepaintManager`,
 body:[
  `Guessing why a Swing app froze wastes hours. The fastest production diagnostic is taking 2–3 thread dumps two seconds apart with [[jcmd <pid> Thread.print]] (or [[jstack <pid>]]) and inspecting thread [[AWT-EventQueue-0]]. A healthy idle EDT sits parked in [[EventQueue.getNextEvent]]; a frozen EDT is stuck in socket I/O, JDBC, disk reads, heavy loops, or [[BLOCKED]] waiting on a monitor held by a background thread.`,
  `Proactively, two lightweight hooks catch issues before customers do: installing a custom [[RepaintManager]] in dev/QA that overrides [[addInvalidComponent]] and [[addDirtyRegion]] to log a stack trace whenever [[!SwingUtilities.isEventDispatchThread()]] (catching off-EDT mutations), and pushing a custom [[EventQueue]] whose [[dispatchEvent]] arms a watchdog timer that logs the live EDT stack trace whenever any single event exceeds 250 ms.`],
 analogy:`A thread dump is a high-speed photograph of the runway mid-gridlock: it points straight at the exact plane (method and line number) blocking the EDT.`,
 codes:[
  {file:'Instead of: guessing which button caused a freeze from user reports',lang:'java',code:`// No telemetry, no thread dumps, no EDT checks in QA:
// "Users say the blotter sometimes hangs for 4 seconds in the afternoon."`},
  {file:'Try: installing an off-EDT RepaintManager checker in dev/QA',lang:'java',code:`RepaintManager.setCurrentManager(new RepaintManager() {
    @Override public synchronized void addDirtyRegion(JComponent c, int x, int y, int w, int h) {
        if (!SwingUtilities.isEventDispatchThread() && c.isShowing()) {
            new IllegalStateException("EDT violation on " + c.getName()).printStackTrace();
        }
        super.addDirtyRegion(c, x, y, w, h);
    }
});`}],
 say:`I diagnose freezes by inspecting AWT-EventQueue-0 in jcmd Thread.print dumps, catch long dispatches with an EventQueue watchdog, and flag off-EDT mutations in QA with a checking RepaintManager.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Bootstrap the OrderDesk frame strictly on the EDT`,
 what:`Start the desktop app from main(), verify that main() is not the EDT, hand off frame construction to EventQueue.invokeLater, configure DISPOSE_ON_CLOSE, and call pack() before setVisible(true). Predict the thread names and isDispatchThread() flags printed in the illustrative output.`,
 files:[{name:`OrderDeskApp.java`,lang:`java`,code:`import javax.swing.*;
import java.awt.*;

public class OrderDeskApp {
    public static void main(String[] args) {
        System.out.printf("main() thread=%s isEDT=%s%n",
            Thread.currentThread().getName(), EventQueue.isDispatchThread());
        EventQueue.invokeLater(OrderDeskApp::createAndShowGui);
    }

    private static void createAndShowGui() {
        System.out.printf("createAndShowGui() thread=%s isEDT=%s%n",
            Thread.currentThread().getName(), EventQueue.isDispatchThread());
        JFrame frame = new JFrame("OrderDesk");
        frame.setDefaultCloseOperation(WindowConstants.DISPOSE_ON_CLOSE);
        frame.add(new JLabel("Connected to OrderDesk", SwingConstants.CENTER));
        frame.pack();
        frame.setLocationRelativeTo(null);
        frame.setVisible(true);
    }
}`}],
 hood:`Launching Swing inside EventQueue.invokeLater guarantees that even component construction and Look-and-Feel initialization occur on AWT-EventQueue-0 before any native window peer is realized. Calling pack() lets layout managers negotiate natural preferred sizes once before displaying the window.`,
 run:{cmd:`$ java OrderDeskApp
main() thread=main isEDT=false
createAndShowGui() thread=AWT-EventQueue-0 isEDT=true
[OrderDesk] frame packed to 214x68 and realized on AWT-EventQueue-0`}},

{title:`Compare EventQueue.invokeLater and invokeAndWait handoffs`,
 what:`Post two non-blocking UI updates with invokeLater and one synchronous confirmation with invokeAndWait from a background worker, then observe what happens when an EDT listener mistakenly calls invokeAndWait. Predict the execution order and the error thrown.`,
 files:[{name:`EdtHandoffDemo.java`,lang:`java`,code:`import java.awt.EventQueue;
import java.util.concurrent.atomic.AtomicBoolean;

public class EdtHandoffDemo {
    public static void runFromWorker() throws Exception {
        EventQueue.invokeLater(() -> System.out.println("1. invokeLater A on " + Thread.currentThread().getName()));
        EventQueue.invokeLater(() -> System.out.println("2. invokeLater B on " + Thread.currentThread().getName()));
        System.out.println("worker continued immediately without blocking");

        AtomicBoolean approved = new AtomicBoolean(false);
        EventQueue.invokeAndWait(() -> {
            approved.set(true);
            System.out.println("3. invokeAndWait prompt answered on " + Thread.currentThread().getName());
        });
        System.out.println("worker resumed with approved=" + approved.get());
    }

    public static void badCallOnEdt() {
        try {
            EventQueue.invokeAndWait(() -> System.out.println("never runs"));
        } catch (Throwable t) {
            System.out.println("EDT calling invokeAndWait -> " + t.getClass().getName() + ": " + t.getMessage());
        }
    }
}`}],
 hood:`The AWT EventQueue drains queued tasks in FIFO order on AWT-EventQueue-0. invokeLater returns immediately so the worker prints before tasks 1 and 2 finish, whereas invokeAndWait parks the worker until task 3 completes; calling invokeAndWait on the EDT itself is rejected immediately with java.lang.Error to prevent self-deadlock.`,
 run:{cmd:`$ java EdtHandoffDemo
worker continued immediately without blocking
1. invokeLater A on AWT-EventQueue-0
2. invokeLater B on AWT-EventQueue-0
3. invokeAndWait prompt answered on AWT-EventQueue-0
worker resumed with approved=true
EDT calling invokeAndWait -> java.lang.Error: Cannot call invokeAndWait from the event dispatcher thread`}},

{title:`Build a granular AbstractTableModel for live orders`,
 what:`Model orders in an immutable record and expose them through OrderTableModel extending AbstractTableModel. Use fireTableRowsInserted and fireTableCellUpdated instead of fireTableDataChanged so JTable preserves selection during live updates.`,
 files:[{name:`OrderTableModel.java`,lang:`java`,code:`import javax.swing.table.AbstractTableModel;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

public class OrderTableModel extends AbstractTableModel {
    public record Order(long id, String symbol, int qty, BigDecimal pnl) {}

    private static final String[] COLS = {"ID", "Symbol", "Qty", "PnL"};
    private final List<Order> rows = new ArrayList<>();

    @Override public int getRowCount() { return rows.size(); }
    @Override public int getColumnCount() { return COLS.length; }
    @Override public String getColumnName(int col) { return COLS[col]; }
    @Override public Class<?> getColumnClass(int col) {
        return switch (col) { case 0 -> Long.class; case 2 -> Integer.class; case 3 -> BigDecimal.class; default -> String.class; };
    }
    @Override public Object getValueAt(int r, int c) {
        Order o = rows.get(r);
        return switch (c) { case 0 -> o.id(); case 1 -> o.symbol(); case 2 -> o.qty(); default -> o.pnl(); };
    }
    public Order getOrderAt(int modelRow) { return rows.get(modelRow); }
    public void addOrder(Order order) {
        int idx = rows.size();
        rows.add(order);
        fireTableRowsInserted(idx, idx);
    }
    public void updatePnl(int modelRow, BigDecimal newPnl) {
        Order old = rows.get(modelRow);
        rows.set(modelRow, new Order(old.id(), old.symbol(), old.qty(), newPnl));
        fireTableCellUpdated(modelRow, 3);
    }
}`}],
 hood:`Returning exact column classes (Long, Integer, BigDecimal) lets JTable pick right-aligned numeric renderers and numeric comparators in TableRowSorter instead of alphabetical string sorting. Firing fireTableRowsInserted and fireTableCellUpdated keeps active row selection and scroll positions intact.`,
 run:{cmd:`$ java OrderTableModelDemo
Selected row before append: modelRow=1 (MSFT)
addOrder(104, NVDA, 200, 1450.00) -> event=INSERT firstRow=3 lastRow=3
updatePnl(1, -320.50) -> event=UPDATE row=1 col=3
Selected row after updates: modelRow=1 (MSFT) [preserved]`}},

{title:`Attach a flyweight TableCellRenderer and TableRowSorter`,
 what:`Render negative PnL cells in bold red while resetting positive cells on every call, attach a TableRowSorter sorted descending by PnL, and translate getSelectedRow() via convertRowIndexToModel(). Predict which order ID is selected at view row 0.`,
 files:[{name:`PnlCellRenderer.java`,lang:`java`,code:`import javax.swing.*;
import javax.swing.table.DefaultTableCellRenderer;
import java.awt.*;
import java.math.BigDecimal;

public class PnlCellRenderer extends DefaultTableCellRenderer {
    private static final Color LOSS_RED = new Color(179, 38, 30);
    private Font boldFont;

    @Override public Component getTableCellRendererComponent(
            JTable table, Object value, boolean isSelected, boolean hasFocus, int row, int col) {
        super.getTableCellRendererComponent(table, value, isSelected, hasFocus, row, col);
        if (boldFont == null) boldFont = table.getFont().deriveFont(Font.BOLD);
        BigDecimal pnl = (BigDecimal) value;
        boolean negative = pnl != null && pnl.signum() < 0;
        setHorizontalAlignment(SwingConstants.RIGHT);
        setForeground(isSelected ? table.getSelectionForeground() : (negative ? LOSS_RED : table.getForeground()));
        setFont(negative ? boldFont : table.getFont());
        return this;
    }
}`},
  {name:`SortedTableWiring.java`,lang:`java`,code:`import javax.swing.*;
import javax.swing.table.TableRowSorter;
import java.math.BigDecimal;
import java.util.List;

public class SortedTableWiring {
    public static JTable createTable(OrderTableModel model) {
        JTable table = new JTable(model);
        table.setDefaultRenderer(BigDecimal.class, new PnlCellRenderer());
        TableRowSorter<OrderTableModel> sorter = new TableRowSorter<>(model);
        sorter.setSortKeys(List.of(new RowSorter.SortKey(3, SortOrder.DESCENDING)));
        table.setRowSorter(sorter);
        table.getSelectionModel().addListSelectionListener(e -> {
            if (!e.getValueIsAdjusting() && table.getSelectedRow() >= 0) {
                int viewRow = table.getSelectedRow();
                int modelRow = table.convertRowIndexToModel(viewRow);
                System.out.printf("viewRow=%d -> modelRow=%d -> orderId=%d%n",
                    viewRow, modelRow, model.getOrderAt(modelRow).id());
            }
        });
        return table;
    }
}`}],
 hood:`Because PnlCellRenderer explicitly sets foreground and font for both negative and non-negative branches, the reused JLabel never leaks red bold styling onto positive rows. When the user clicks view row 0 under a descending PnL sort, convertRowIndexToModel(0) maps cleanly to model row 3 (order 104).`,
 run:{cmd:`$ java SortedTableWiringDemo
Model rows: [0:id=101 pnl=120.00, 1:id=102 pnl=-320.50, 2:id=103 pnl=540.00, 3:id=104 pnl=1450.00]
Sorted view (PnL DESC): [view0=104, view1=103, view2=101, view3=102]
User selects top row -> viewRow=0 -> modelRow=3 -> orderId=104
Renderer check: row3=-320.50 fg=#B3261E bold=true | row2=120.00 fg=#141923 bold=false`}},

{title:`Compose responsive panels with BorderLayout, GridBagLayout, and dynamic chips`,
 what:`Build an outer BorderLayout shell, a GridBagLayout order-entry form (with MigLayout constraint comparison), and a dynamic filter-chip bar that calls revalidate() and repaint() when chips are added at runtime.`,
 files:[{name:`OrderDeskLayout.java`,lang:`java`,code:`import javax.swing.*;
import java.awt.*;

public class OrderDeskLayout {
    public static JPanel buildShell(JTable table, JPanel chipBar) {
        JPanel root = new JPanel(new BorderLayout(8, 8));
        root.setBorder(BorderFactory.createEmptyBorder(8, 8, 8, 8));
        root.add(chipBar, BorderLayout.NORTH);
        root.add(new JScrollPane(table), BorderLayout.CENTER);
        root.add(buildEntryForm(), BorderLayout.SOUTH);
        return root;
    }

    public static JPanel buildEntryForm() {
        JPanel form = new JPanel(new GridBagLayout());
        GridBagConstraints gbc = new GridBagConstraints();
        gbc.insets = new Insets(4, 4, 4, 4);
        gbc.gridx = 0; gbc.gridy = 0; gbc.weightx = 0.0; gbc.fill = GridBagConstraints.NONE;
        form.add(new JLabel("Symbol:"), gbc);
        gbc.gridx = 1; gbc.weightx = 1.0; gbc.fill = GridBagConstraints.HORIZONTAL;
        form.add(new JTextField(12), gbc); // MigLayout equivalent: new MigLayout("fillx"), "growx"
        gbc.gridx = 2; gbc.weightx = 0.0; gbc.fill = GridBagConstraints.NONE;
        form.add(new JButton("Submit"), gbc);
        return form;
    }

    public static void addFilterChip(JPanel chipBar, String text) {
        chipBar.add(new JLabel("[" + text + "]"));
        chipBar.revalidate();
        chipBar.repaint();
    }
}`}],
 hood:`BorderLayout gives all extra horizontal and vertical space to the JScrollPane in CENTER while keeping NORTH and SOUTH at their preferred heights. Inside the GridBagLayout form, weightx=1.0 with HORIZONTAL fill stretches only the text field; calling revalidate() marks the validate root dirty so layout runs before repaint() draws the new chip.`,
 run:{cmd:`$ java OrderDeskLayoutDemo
addFilterChip("OPEN") without revalidate() -> chip bounds=(0,0,0,0) visible=false
addFilterChip("OPEN") with revalidate()+repaint() -> chip bounds=(8,5,54,18) visible=true
Resize frame 640x400 -> 960x600: JTextField width grew 412px -> 732px; Button stayed 84px`}},

{title:`Stream slow queries with SwingWorker, publish/process, and cancellation`,
 what:`Load 500 orders off the EDT in a SwingWorker, coalesce chunks through publish/process, support mid-flight cancel(true), and always call get() inside done() to surface failures. Predict how many process() batches run vs published items.`,
 files:[{name:`OrderLoadWorker.java`,lang:`java`,code:`import javax.swing.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.ExecutionException;

public class OrderLoadWorker extends SwingWorker<Integer, OrderTableModel.Order> {
    private final OrderTableModel model;
    private final JLabel statusLabel;
    private final JButton loadButton;

    public OrderLoadWorker(OrderTableModel model, JLabel statusLabel, JButton loadButton) {
        this.model = model; this.statusLabel = statusLabel; this.loadButton = loadButton;
    }

    @Override protected Integer doInBackground() throws Exception {
        int loaded = 0;
        for (int i = 1; i <= 500; i++) {
            if (isCancelled()) break;
            Thread.sleep(1); // illustrative streaming DB cursor latency
            publish(new OrderTableModel.Order(1000L + i, "SYM" + (i % 10), i * 5, BigDecimal.valueOf(i)));
            loaded++;
        }
        return loaded;
    }

    @Override protected void process(List<OrderTableModel.Order> chunks) {
        for (OrderTableModel.Order o : chunks) model.addOrder(o);
    }

    @Override protected void done() {
        loadButton.setEnabled(true);
        if (isCancelled()) { statusLabel.setText("Cancelled"); return; }
        try {
            statusLabel.setText("Loaded " + get() + " orders");
        } catch (ExecutionException ex) {
            statusLabel.setText("Error: " + ex.getCause().getMessage());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }
}`}],
 hood:`SwingWorker batches published objects via an internal AccumulativeRunnable, so 500 publish() calls collapse into far fewer EDT process() invocations. Checking isCancelled() before every iteration lets cancel(true) stop promptly, and checking isCancelled() before get() in done() avoids CancellationException while still surfacing any ExecutionException.`,
 run:{cmd:`$ java OrderLoadWorkerDemo
doInBackground() running on SwingWorker-pool-1-thread-1 (isEDT=false)
publish() called 500 times -> process() invoked 14 times on AWT-EventQueue-0 (avg batch=35.7)
done() on AWT-EventQueue-0 -> status="Loaded 500 orders"
Cancel mid-run after 120ms -> isCancelled()=true -> done() status="Cancelled" (stopped at row 118)`}},

{title:`Paint a custom sparkline with paintComponent and dirty-region repaints`,
 what:`Build a custom RiskSparkline JComponent that overrides paintComponent, clears its background via super.paintComponent(g), isolates Graphics2D attributes using create/dispose, and repaints only the newly appended pixel strip.`,
 files:[{name:`RiskSparkline.java`,lang:`java`,code:`import javax.swing.*;
import java.awt.*;
import java.util.Arrays;

public class RiskSparkline extends JComponent {
    private final int[] values = new int[100];
    private int count = 0;

    public RiskSparkline() {
        setOpaque(true);
        setBackground(Color.WHITE);
        setPreferredSize(new Dimension(200, 40));
    }

    public void appendSample(int y) {
        if (count == values.length) {
            System.arraycopy(values, 1, values, 0, values.length - 1);
            values[values.length - 1] = y;
            repaint(); // full scroll requires repainting whole width
            return;
        }
        values[count++] = y;
        int dirtyX = Math.max(0, (count - 2) * 2);
        repaint(dirtyX, 0, 6, getHeight()); // mark only the newly drawn 6px strip dirty
    }

    @Override protected void paintComponent(Graphics g) {
        super.paintComponent(g);
        if (count < 2) return;
        Graphics2D g2 = (Graphics2D) g.create();
        try {
            g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g2.setColor(new Color(15, 118, 110));
            g2.setStroke(new BasicStroke(1.5f));
            for (int i = 1; i < count; i++) {
                g2.drawLine((i - 1) * 2, values[i - 1], i * 2, values[i]);
            }
        } finally {
            g2.dispose();
        }
    }
}`}],
 hood:`Because setOpaque(true) promises every pixel inside the component bounds will be painted, super.paintComponent(g) fills the clip rectangle with the background color before drawing the polyline. RepaintManager clips the off-screen double buffer to the 6x40 dirty rectangle on incremental ticks and blits only that slice to the screen.`,
 run:{cmd:`$ java RiskSparklineDemo
appendSample(22) at count=14 -> repaint(24, 0, 6, 40)
paintComponent() clip=java.awt.Rectangle[x=24,y=0,width=6,height=40] doubleBuffered=true
Graphics2D copy disposed in finally -> parent border stroke untouched`}},

{title:`Drive periodic UI updates with javax.swing.Timer`,
 what:`Schedule a 1 Hz status clock and a 50 ms animated indicator using javax.swing.Timer with coalescing enabled, verify every callback runs on AWT-EventQueue-0, and stop the timer cleanly when the window closes.`,
 files:[{name:`HeartbeatController.java`,lang:`java`,code:`import javax.swing.*;
import java.awt.EventQueue;
import java.awt.event.WindowAdapter;
import java.awt.event.WindowEvent;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;

public class HeartbeatController {
    private final Timer uiTimer;
    private int ticks = 0;

    public HeartbeatController(JFrame owner, JLabel clockLabel) {
        this.uiTimer = new Timer(50, e -> {
            ticks++;
            if (ticks % 20 == 0) {
                String now = LocalTime.now().truncatedTo(ChronoUnit.SECONDS).toString();
                clockLabel.setText("EDT tick=" + ticks + " time=" + now + " isEDT=" + EventQueue.isDispatchThread());
            }
        });
        this.uiTimer.setCoalesce(true);
        owner.addWindowListener(new WindowAdapter() {
            @Override public void windowClosed(WindowEvent e) {
                uiTimer.stop();
            }
        });
    }

    public void start() { uiTimer.start(); }
}`}],
 hood:`javax.swing.Timer runs a shared background scheduler that posts ActionEvents onto the EDT rather than invoking your listener directly from a timer thread. When setCoalesce(true) is active and the EDT stalls for 220 ms, the four overdue 50 ms ticks collapse into one event instead of bursting four back-to-back callbacks.`,
 run:{cmd:`$ java HeartbeatControllerDemo
tick=20 time=14:32:01 isEDT=true thread=AWT-EventQueue-0
Simulated 220ms EDT pause with setCoalesce(true) -> queued ticks coalesced: 4 -> 1 ActionEvent
Window closed -> uiTimer.stop() called -> isRunning()=false`}},

{title:`Eliminate dialog memory leaks with windowClosed() and weak listeners`,
 what:`Attach a dialog to a long-lived PropertyChangeSupport market bus, detach the listener deterministically on windowClosed(), and also wrap listeners with a WeakPropertyChangeListener safety net so forgotten cleanups cannot pin closed dialogs in heap.`,
 files:[{name:`WeakPropertyChangeListener.java`,lang:`java`,code:`import java.beans.PropertyChangeEvent;
import java.beans.PropertyChangeListener;
import java.beans.PropertyChangeSupport;
import java.lang.ref.WeakReference;

public class WeakPropertyChangeListener implements PropertyChangeListener {
    private final WeakReference<PropertyChangeListener> delegateRef;
    private final PropertyChangeSupport source;

    public WeakPropertyChangeListener(PropertyChangeListener delegate, PropertyChangeSupport source) {
        this.delegateRef = new WeakReference<>(delegate);
        this.source = source;
    }

    @Override public void propertyChange(PropertyChangeEvent evt) {
        PropertyChangeListener delegate = delegateRef.get();
        if (delegate == null) {
            source.removePropertyChangeListener(this);
        } else {
            delegate.propertyChange(evt);
        }
    }
}`},
  {name:`LeakFreeDialog.java`,lang:`java`,code:`import javax.swing.*;
import java.awt.event.WindowAdapter;
import java.awt.event.WindowEvent;
import java.beans.PropertyChangeListener;
import java.beans.PropertyChangeSupport;

public class LeakFreeDialog extends JDialog {
    private final PropertyChangeListener strongListener;

    public LeakFreeDialog(JFrame owner, PropertyChangeSupport bus) {
        super(owner, "Order Detail", false);
        setDefaultCloseOperation(DISPOSE_ON_CLOSE);
        JLabel bidLabel = new JLabel("Bid: --");
        add(bidLabel);
        this.strongListener = evt -> bidLabel.setText("Bid: " + evt.getNewValue());
        WeakPropertyChangeListener weak = new WeakPropertyChangeListener(strongListener, bus);
        bus.addPropertyChangeListener(weak);
        addWindowListener(new WindowAdapter() {
            @Override public void windowClosed(WindowEvent e) {
                bus.removePropertyChangeListener(weak);
            }
        });
        pack();
    }
}`}],
 hood:`Keeping strongListener as a field on LeakFreeDialog prevents GC from collecting the listener while the dialog is open. Removing weak in windowClosed() frees the listener slot immediately on close, and if any subclass forgets cleanup, WeakReference still allows GC to reclaim the disposed dialog and self-unregister on the next event.`,
 run:{cmd:`$ java DialogLeakTest
LeakyDialog: opened=100 closed=100 aliveAfterGC=100 busListeners=100 (LEAK!)
LeakFreeDialog: opened=100 closed=100 aliveAfterGC=0 busListeners=0 (OK)`}},

{title:`Detect off-EDT mutations and slow dispatches automatically`,
 what:`Install a CheckingRepaintManager to catch off-EDT Swing mutations immediately in QA, push an EventQueue dispatch watchdog that dumps the EDT stack when any event exceeds 250 ms, and inspect a jcmd Thread.print snippet showing an EDT freeze.`,
 files:[{name:`EdtDiagnostics.java`,lang:`java`,code:`import javax.swing.*;
import java.awt.*;
import java.util.concurrent.*;

public class EdtDiagnostics {
    public static void installRepaintChecker() {
        RepaintManager.setCurrentManager(new RepaintManager() {
            @Override public synchronized void addDirtyRegion(JComponent c, int x, int y, int w, int h) {
                if (!SwingUtilities.isEventDispatchThread() && c.isShowing()) {
                    System.err.println("[EDT-VIOLATION] off-EDT dirty region on " + c.getClass().getSimpleName()
                        + " from thread=" + Thread.currentThread().getName());
                }
                super.addDirtyRegion(c, x, y, w, h);
            }
        });
    }

    public static void installWatchdog(long thresholdMs) {
        ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "edt-watchdog"); t.setDaemon(true); return t;
        });
        Toolkit.getDefaultToolkit().getSystemEventQueue().push(new EventQueue() {
            @Override protected void dispatchEvent(AWTEvent event) {
                Thread edt = Thread.currentThread();
                ScheduledFuture<?> alarm = watchdog.schedule(() -> {
                    System.err.println("[EDT-FREEZE > " + thresholdMs + "ms] " + event.getClass().getSimpleName());
                    for (StackTraceElement el : edt.getStackTrace()) System.err.println("    at " + el);
                }, thresholdMs, TimeUnit.MILLISECONDS);
                try { super.dispatchEvent(event); } finally { alarm.cancel(false); }
            }
        });
    }
}`}],
 hood:`CheckingRepaintManager intercepts nearly every off-EDT UI mutation because text, color, and model changes trigger addInvalidComponent or addDirtyRegion. The EventQueue watchdog runs on a daemon thread and captures the live EDT stack trace right in the middle of a freeze—matching what you see manually with jcmd <pid> Thread.print.`,
 run:{cmd:`$ jcmd 48210 Thread.print | grep -A 6 "AWT-EventQueue-0"
"AWT-EventQueue-0" #24 prio=6 runnable
   java.lang.Thread.State: RUNNABLE
        at java.net.SocketInputStream.socketRead0(Native Method)
        at com.orderdesk.ExportAction.writeCsvToShare(ExportAction.java:84)
        at com.orderdesk.ExportAction.actionPerformed(ExportAction.java:41)
        at javax.swing.AbstractButton.fireActionPerformed(AbstractButton.java:1972)
[EDT-VIOLATION] off-EDT dirty region on JLabel from thread=market-feed-1`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'swing-q-01',short:`EDT rule`,q:`Why did Swing adopt a single-threaded Event Dispatch Thread rule instead of synchronizing every component method?`,
 opts:[
  "Tree locking causes AB-BA deadlocks and slows painting",
  "Java did not support synchronized blocks when Swing was first released in JDK 1.2",
  "Operating system window handles refuse to run on any JVM with more than one thread",
  "Single-threaded execution automatically eliminates memory leaks in Swing listeners"
 ],ans:0,
 exp:`Application code walks component trees top-down while AWT events walk bottom-up; locking every component invites deadlocks and adds lock overhead to every paint pass.`},

{id:'swing-q-02',short:`Main thread`,q:`When a Swing desktop program starts in public static void main(String[] args), which thread runs main() and how should the JFrame be created?`,
 opts:[
  "main() already runs on AWT-EventQueue-0, so JFrame can be built directly without wrapping",
  "main() runs on thread 'main'; wrap frame creation in EventQueue.invokeLater",
  "main() runs on the garbage collector thread; wrap frame creation in EventQueue.invokeAndWait",
  "main() runs on an AWT native peer thread; wrap frame creation in a java.util.Timer task"
 ],ans:1,
 exp:`main() runs on the ordinary 'main' thread (EventQueue.isDispatchThread() == false). Wrapping creation and setVisible(true) in EventQueue.invokeLater confines the entire UI lifecycle to the EDT.`},

{id:'swing-q-03',short:`invokeAndWait`,q:`What happens if an ActionListener running on the Event Dispatch Thread calls EventQueue.invokeAndWait(runnable)?`,
 opts:[
  "The runnable executes synchronously on the EDT immediately with no error or overhead",
  "Swing silently converts the call into EventQueue.invokeLater to prevent a freeze",
  "EventQueue throws java.lang.Error because invokeAndWait cannot run on the EDT",
  "The AWT toolkit spawns a second Event Dispatch Thread to execute the runnable safely"
 ],ans:2,
 exp:`Waiting on the EDT for a task queued behind the current EDT event would self-deadlock immediately, so EventQueue checks isDispatchThread() and throws java.lang.Error.`},

{id:'swing-q-04',short:`invokeLater lock`,q:`A background thread holds lock L and calls EventQueue.invokeAndWait(...) to update a label, while a button click on the EDT tries to acquire lock L. What happens?`,
 opts:[
  "The EDT preempts the background thread and temporarily steals lock L to finish painting",
  "EventQueue automatically drops the queued invokeAndWait task after a 100 ms timeout",
  "The JVM converts lock L into a reentrant read lock so both threads proceed together",
  "Both threads deadlock: the worker waits for the EDT while the EDT waits for lock L"
 ],ans:3,
 exp:`Classic AB-BA deadlock: never call invokeAndWait while holding locks that the EDT may contend for. Copy data, release locks, and prefer invokeLater.`},

{id:'swing-q-05',short:`SwingWorker chunks`,q:`A SwingWorker calls publish(order) 400 times inside doInBackground(). How does process(List<Order> chunks) run?`,
 opts:[
  "It runs 400 times on the worker pool thread, once immediately for each publish() call",
  "It runs once after doInBackground() returns, receiving all 400 items inside a single array",
  "It runs on the EDT with coalesced batches, so fewer than 400 calls occur",
  "It runs on a dedicated RepaintManager thread that bypasses the AWT EventQueue completely"
 ],ans:2,
 exp:`SwingWorker accumulates published items and delivers coalesced List<V> batches to process() on the EDT, preventing high-rate background producers from flooding the EventQueue.`},

{id:'swing-q-06',short:`SwingWorker errors`,q:`An IOException is thrown inside SwingWorker.doInBackground(), and done() re-enables a button without calling get(). What happens to the exception?`,
 opts:[
  "It is silently swallowed by the worker's FutureTask until get() is called",
  "Swing automatically pops up a JOptionPane showing the full stack trace on the EDT",
  "The JVM prints the stack trace to stderr and terminates AWT-EventQueue-0 immediately",
  "SwingWorker retries doInBackground() three times with exponential backoff before failing"
 ],ans:0,
 exp:`Exceptions thrown in doInBackground() are stored inside the underlying FutureTask. Calling get() in done() (after checking isCancelled()) surfaces them as ExecutionException.`},

{id:'swing-q-07',short:`Worker cancel`,q:`You call worker.cancel(true) on a running SwingWorker whose doInBackground() loops over a large file without checking isCancelled() or handling interruption. What happens?`,
 opts:[
  "The JVM forcibly kills the worker thread at the next bytecode instruction safely",
  "Swing immediately closes the file descriptor and invokes process() with partial results",
  "The EDT blocks until the worker thread exits the loop and releases all open file handles",
  "The loop keeps running; cancel(true) requires cooperative isCancelled checks"
 ],ans:3,
 exp:`Java thread cancellation is cooperative. Calling cancel(true) sets the interrupt flag and cancelled state, so doInBackground() must check isCancelled() and respect InterruptedException.`},

{id:'swing-q-08',short:`Table events`,q:`You update a single price cell in row 12 of a 10,000-row AbstractTableModel while the user has row 12 selected. Which notification method is best?`,
 opts:[
  "fireTableStructureChanged() so JTable rebuilds all TableColumns and caches cleanly",
  "fireTableCellUpdated(12, priceCol) to repaint one cell and keep selection intact",
  "fireTableDataChanged() because it guarantees every cached renderer is flushed immediately",
  "table.updateUI() so the Look-and-Feel delegate re-reads the entire model from row zero"
 ],ans:1,
 exp:`fireTableCellUpdated notifies JTable about the exact changed cell, preserving selection, scroll position, and active editors. fireTableDataChanged resets selection and triggers full re-sorting.`},

{id:'swing-q-09',short:`RowSorter index`,q:`A JTable has a TableRowSorter active. The user selects a row and clicks Delete. Which expression gets the right row in OrderTableModel?`,
 opts:[
  "table.getSelectedRow() passed directly to model.getOrderAt(row), since sorting reorders the list",
  "table.convertRowIndexToModel(table.getSelectedRow()) after checking >= 0",
  "table.convertRowIndexToView(table.getSelectedRow()) because view indices match the database ID",
  "table.getRowCount() - 1 - table.getSelectedRow() whenever descending sort order is active"
 ],ans:1,
 exp:`TableRowSorter keeps the underlying TableModel list unchanged and maintains a view-to-model mapping. Always check viewRow >= 0 and translate via convertRowIndexToModel(viewRow).`},

{id:'swing-q-10',short:`Cell renderer`,q:`Why must a custom TableCellRenderer reset foreground and font in the else-branch for normal rows?`,
 opts:[
  "Because Swing stores cell colors in static fields shared across every JTable in the process",
  "Because DefaultTableCellRenderer throws NullPointerException unless both branches call setFont",
  "Because JTable freezes the table header whenever two adjacent cells have different foreground colors",
  "Because JTable reuses one flyweight component across cells, so prior settings persist"
 ],ans:3,
 exp:`JTable rubber-stamps the same renderer component for each visible cell. Any attribute altered for one cell stays altered for later cells unless explicitly restored.`},

{id:'swing-q-11',short:`Cell editor`,q:`How does a JTable TableCellEditor differ from a TableCellRenderer during normal scrolling and editing?`,
 opts:[
  "An editor is mounted as a live component only while editing; renderers only rubber-stamp",
  "A renderer creates one persistent JLabel per cell, whereas an editor shares one static JTextField",
  "An editor runs on a background SwingWorker thread so typing never blocks the EDT",
  "A renderer writes validated changes back to TableModel.setValueAt() after every paint cycle"
 ],ans:0,
 exp:`Renderers are never added permanently to the container hierarchy; they are merely painted at cell bounds. Only the single active cell editor is installed as a live interactive child component.`},

{id:'swing-q-12',short:`Dynamic layout`,q:`You call panel.add(newChip) on an already-visible JPanel and then call panel.repaint(), yet the new chip never appears until you resize the JFrame. Why?`,
 opts:[
  "JPanel ignores components added after setVisible(true) unless you construct a brand-new JFrame",
  "Swing double buffering caches the initial child list permanently until updateUI() is called",
  "repaint() does not run the layout manager; call panel.revalidate() before panel.repaint()",
  "BorderLayout cannot display more than five total components anywhere inside a Swing window"
 ],ans:2,
 exp:`A newly added component starts with bounds (0, 0, 0, 0). Calling revalidate() invalidates the layout hierarchy and schedules layout on the EDT; repaint() then redraws the updated bounds.`},

{id:'swing-q-13',short:`GridBagLayout`,q:`In a GridBagLayout form row with a JLabel in column 0 and a JTextField in column 1, which constraint lets only the text field expand horizontally as the window widens?`,
 opts:[
  "Set weightx=1.0 on the JLabel and weightx=0.0 on the JTextField with GridBagConstraints.NONE",
  "Call frame.setResizable(false) and set a fixed setPreferredSize(new Dimension(400, 24))",
  "Set gridwidth=GridBagConstraints.REMAINDER on the JLabel so the field wraps underneath it",
  "Set weightx=1.0 and fill=GridBagConstraints.HORIZONTAL on the JTextField"
 ],ans:3,
 exp:`weightx distributes extra horizontal space among columns, and fill=HORIZONTAL tells the component to stretch across its allocated display area rather than staying centered at preferred size.`},

{id:'swing-q-14',short:`paintComponent`,q:`Why should custom Swing drawing override paintComponent(Graphics g) and call super.paintComponent(g) first?`,
 opts:[
  "Because JComponent.paint() is declared final and cannot be overridden in any Swing subclass",
  "Because super.paintComponent(g) flushes the AWT EventQueue and starts the SwingWorker pool",
  "Because paintComponent preserves double buffering/borders and super clears the background",
  "Because Graphics2D antialiasing throws IllegalStateException unless super runs on a worker thread"
 ],ans:2,
 exp:`JComponent.paint() orchestrates paintComponent, paintBorder, and paintChildren inside RepaintManager's double-buffered pass. Calling super.paintComponent(g) lets the UI delegate clear the background cleanly.`},

{id:'swing-q-15',short:`Graphics2D copy`,q:`Inside paintComponent(Graphics g), you change the stroke, color, and affine transform. What is the safest way to avoid corrupting sibling or border painting?`,
 opts:[
  "Call g.dispose() directly on the Graphics parameter passed into paintComponent before returning",
  "Create a copy with (Graphics2D) g.create() and dispose the copy in a finally block",
  "Allocate a fresh BufferedImage on every paint call and never touch the passed Graphics object",
  "Synchronize on the JPanel instance while calling g.setStroke() so borders wait until painting ends"
 ],ans:1,
 exp:`Never dispose the system-provided Graphics object. Creating a scratch copy with g.create() and calling g2.dispose() in finally guarantees your transform, clip, and stroke changes never leak.`},

{id:'swing-q-16',short:`Swing Timer`,q:`Why is javax.swing.Timer preferred over java.util.Timer for driving a 1 Hz status clock label in Swing?`,
 opts:[
  "javax.swing.Timer delivers ActionEvents on the EDT and coalesces delayed ticks",
  "java.util.Timer cannot fire faster than once per minute on modern macOS and Linux JVMs",
  "javax.swing.Timer automatically runs SQL queries on a worker pool before updating the JLabel",
  "java.util.Timer is deprecated for removal and throws UnsupportedOperationException in JDK 21"
 ],ans:0,
 exp:`javax.swing.Timer posts ActionEvents directly onto AWT-EventQueue-0 and defaults to setCoalesce(true), whereas java.util.Timer invokes TimerTask.run() on a non-EDT background thread.`},

{id:'swing-q-17',short:`Listener leak`,q:`Each time a user opens and closes an OrderDetailDialog, heap usage grows by 15 MB. The dialog registers a lambda PropertyChangeListener on a singleton MarketBus. Why does it leak?`,
 opts:[
  "The singleton bus strongly retains the lambda, which captures the dialog's this reference",
  "Java lambdas are stored in native Metaspace memory and can never be garbage-collected by the JVM",
  "Calling dialog.dispose() hides the window visually but is ignored unless System.gc() runs next",
  "PropertyChangeSupport copies the entire Swing component tree into a static ThreadLocal map"
 ],ans:0,
 exp:`A lambda that references any field or method of the dialog captures this. As long as the singleton MarketBus holds that listener strongly, GC cannot reclaim the closed dialog.`},

{id:'swing-q-18',short:`Weak listener`,q:`You wrap a dialog's listener in a WeakPropertyChangeListener and register the wrapper on a singleton bus without keeping any field reference to the real listener on the dialog. What goes wrong?`,
 opts:[
  "The WeakReference pins the dialog in memory forever and makes the leak even worse than before",
  "PropertyChangeSupport rejects any listener class that holds a WeakReference field at runtime",
  "The real listener becomes eligible for GC immediately and stops receiving events while open",
  "The Event Dispatch Thread blocks on every propertyChange event waiting for the GC finalizer"
 ],ans:2,
 exp:`If nothing holds a strong reference to the real listener, the next minor GC collects it even while the dialog is still open. Store the real listener in a field on the dialog so their lifetimes match.`},

{id:'swing-q-19',short:`Freeze dump`,q:`A Swing app freezes for 5 seconds intermittently. You capture a jcmd Thread.print dump during a freeze. What confirms the freeze is an EDT blockage?`,
 opts:[
  "A SwingWorker-pool thread is in state RUNNABLE inside SocketInputStream.socketRead0",
  "The main thread has already terminated and no longer appears in the thread dump output",
  "Thread AWT-EventQueue-0 is parked in WAITING inside EventQueue.getNextEvent() waiting for input",
  "Thread AWT-EventQueue-0 is stuck in I/O, heavy CPU, or BLOCKED on an application lock"
 ],ans:3,
 exp:`An idle healthy EDT waits in EventQueue.getNextEvent(). Seeing AWT-EventQueue-0 executing blocking I/O, long CPU work, or BLOCKED on a monitor directly identifies the freeze root cause.`},

{id:'swing-q-20',short:`RepaintManager`,q:`How can a custom RepaintManager help catch Swing threading bugs during automated QA runs?`,
 opts:[
  "It automatically redirects every off-EDT component mutation onto EventQueue.invokeLater safely",
  "It logs stack traces when addDirtyRegion or addInvalidComponent runs off the EDT",
  "It disables double buffering so off-EDT race conditions immediately crash the native OS window",
  "It freezes all background SwingWorker threads whenever a JComponent is painting on screen"
 ],ans:1,
 exp:`Because almost every Swing UI mutation calls addDirtyRegion() or addInvalidComponent(), overriding those hooks in a QA RepaintManager to check !SwingUtilities.isEventDispatchThread() exposes violations with exact stack traces.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'swing-d-01',title:`The whole window goes blank grey for 8 seconds during CSV export`,
 symptom:`Clicking "Export CSV" stops live price ticks and makes the window unresponsive for 8s.
jcmd Thread.print mid-freeze:
"AWT-EventQueue-0" RUNNABLE
    at java.io.FileOutputStream.writeBytes(Native Method)
    at com.orderdesk.ExportAction.actionPerformed(ExportAction.java:39)`,
 file:`ExportAction.java`,lang:`java`,code:`exportBtn.addActionListener(e -> {
    statusBar.setText("Exporting...");
    exportBtn.repaint();
    writeOrdersToNetworkShare(model.getSnapshot()); // look here: blocking I/O on the EDT
    statusBar.setText("Done");
});`,
 opts:[
  "Calling exportBtn.repaint() before writing causes a deadlock inside RepaintManager",
  "FileOutputStream is not thread-safe and must be synchronized on the JFrame instance",
  "The network share buffer is too small, so BufferedOutputStream alone would keep UI smooth",
  "Blocking I/O inside actionPerformed stalls AWT-EventQueue-0; offload to SwingWorker"
 ],ans:3,
 exp:`actionPerformed runs on AWT-EventQueue-0. Neither repaint() nor larger buffers let paint events run while the EDT is blocked in I/O. Snapshot rows on the EDT and write the file in SwingWorker.doInBackground().`},

{id:'swing-d-02',title:`Clicking "Sync Positions" throws java.lang.Error and breaks the dialog`,
 symptom:`Exception in thread "AWT-EventQueue-0" java.lang.Error:
  Cannot call invokeAndWait from the event dispatcher thread
    at java.awt.EventQueue.invokeAndWait(EventQueue.java:1352)
    at com.orderdesk.PositionPanel.refreshSummary(PositionPanel.java:64)`,
 file:`PositionPanel.java`,lang:`java`,code:`syncButton.addActionListener(e -> refreshSummary());

void refreshSummary() {
    EventQueue.invokeAndWait(() -> summaryLabel.setText(formatSummary())); // look here: already on EDT
}`,
 opts:[
  "invokeAndWait cannot be called on the EDT; check isDispatchThread() or use invokeLater",
  "summaryLabel.setText() must only be called from a background SwingWorker thread instead",
  "ActionListener runs on a daemon thread pool that lacks permission to access EventQueue",
  "EventQueue.invokeAndWait requires a modal JDialog to be visible before it can be invoked"
 ],ans:0,
 exp:`refreshSummary() was shared between background callers and an EDT button handler. Calling invokeAndWait on the EDT throws java.lang.Error; branch on EventQueue.isDispatchThread() or always use invokeLater.`},

{id:'swing-d-03',title:`Traders cancel the wrong order whenever the blotter is sorted`,
 symptom:`Blotter sorted by Symbol ASC: view row 0 shows AAPL (model row 4).
Trader clicks row 0 and presses "Cancel Order".
Audit log: Cancelled TSLA (model row 0) instead of AAPL!`,
 file:`BlotterActions.java`,lang:`java`,code:`cancelBtn.addActionListener(e -> {
    int row = table.getSelectedRow();
    if (row >= 0) {
        Order target = tableModel.getOrderAt(row); // look here: view index used as model index
        orderGateway.cancel(target.id());
    }
});`,
 opts:[
  "TableRowSorter mutates the backing ArrayList asynchronously without notifying the table",
  "JTable.getSelectedRow() returns a 1-based index whenever a column header sort icon is active",
  "getSelectedRow() returns a view index; map via table.convertRowIndexToModel(row)",
  "OrderTableModel must override hashCode() and equals() so RowSorter keeps rows aligned"
 ],ans:2,
 exp:`When TableRowSorter is attached, view row 0 is rarely model row 0. Always translate via int modelRow = table.convertRowIndexToModel(row) before indexing into your TableModel.`},

{id:'swing-d-04',title:`Positive PnL cells randomly turn bold red after scrolling past one loss`,
 symptom:`Row 3 has PnL = -420.00 (correctly bold red).
After scrolling down, rows 4..18 with positive PnL (+150.00, +890.00) also render bold red.`,
 file:`PnlRenderer.java`,lang:`java`,code:`@Override public Component getTableCellRendererComponent(
        JTable t, Object val, boolean sel, boolean foc, int r, int c) {
    super.getTableCellRendererComponent(t, val, sel, foc, r, c);
    if (((BigDecimal) val).signum() < 0) { // look here: no else branch to reset style
        setForeground(LOSS_RED);
        setFont(boldFont);
    }
    return this;
}`,
 opts:[
  "DefaultTableCellRenderer caches rendered cell bitmaps forever inside RepaintManager",
  "JTable reuses one renderer component; reset foreground and font for non-negative cells",
  "BigDecimal.signum() returns -1 for positive values whenever the cell is currently selected",
  "JTable requires allocating a new JLabel inside getTableCellRendererComponent on every call"
 ],ans:1,
 exp:`JTable rubber-stamps the exact same JLabel for every cell in the column. Without resetting foreground and font in the non-negative branch, red bold styling bleeds into every cell painted afterward.`},

{id:'swing-d-05',title:`Custom sparkline smears overlapping ghost lines when resized`,
 symptom:`Resizing the workstation or scrolling the sparkline leaves old curves smeared behind new ones,
and artifacts from underlying panels show through transparent corners.`,
 file:`SparklinePanel.java`,lang:`java`,code:`@Override protected void paintComponent(Graphics g) {
    // look here: super.paintComponent(g) is missing
    Graphics2D g2 = (Graphics2D) g.create();
    try {
        g2.setColor(TEAL);
        g2.drawPolyline(xs, ys, count);
    } finally { g2.dispose(); }
}`,
 opts:[
  "Missing super.paintComponent(g) leaves stale buffer pixels un-cleared before drawing",
  "Calling g2.dispose() in finally deletes the off-screen double buffer used by RepaintManager",
  "drawPolyline cannot render on opaque components unless setDoubleBuffered(false) is enabled",
  "Graphics2D requires calling Toolkit.getDefaultToolkit().sync() before every line segment"
 ],ans:0,
 exp:`Without super.paintComponent(g), Swing never clears the dirty region with the background color, so previous pixels in the reused off-screen buffer remain smeared underneath new strokes.`},

{id:'swing-d-06',title:`Search button re-enables with an empty table and no error when the DB is down`,
 symptom:`Database server is unreachable (ConnectException).
User clicks Search: spinner hides after 2s, table stays empty, no error dialog or log appears.`,
 file:`SearchWorker.java`,lang:`java`,code:`@Override protected List<Order> doInBackground() throws Exception {
    return dao.search(query); // throws ConnectException
}
@Override protected void done() {
    spinner.setVisible(false);
    searchBtn.setEnabled(true); // look here: get() is never called
}`,
 opts:[
  "SwingWorker ignores checked exceptions unless doInBackground() wraps them in RuntimeException",
  "ConnectException is silently caught by JTable whenever the model has zero rows to paint",
  "SwingWorker's thread pool swallows network errors unless execute() runs on a daemon thread",
  "Background exceptions stay hidden until done() calls get() to unwrap the failure"
 ],ans:3,
 exp:`SwingWorker extends FutureTask: exceptions thrown inside doInBackground() are captured and only rethrown (wrapped in ExecutionException) when done() calls get().`},

{id:'swing-d-07',title:`Heap grows by 40 MB per opened OrderDetailDialog until OutOfMemoryError`,
 symptom:`After 4 hours: 180 closed OrderDetailDialogs retained in heap dump.
GC root path: MarketDataBus -> listeners[] -> OrderDetailDialog$$Lambda -> OrderDetailDialog`,
 file:`OrderDetailDialog.java`,lang:`java`,code:`public OrderDetailDialog(JFrame owner, MarketDataBus bus, String sym) {
    super(owner, sym, false);
    setDefaultCloseOperation(DISPOSE_ON_CLOSE);
    bus.addTickListener(tick -> priceLabel.setText(tick.price())); // look here: never removed
    pack();
}`,
 opts:[
  "DISPOSE_ON_CLOSE only minimizes JDialogs; you must call System.gc() in the Close button",
  "The bus strongly retains the capturing lambda; remove it on windowClosed()",
  "Non-modal JDialogs are pinned permanently by the AWT native peer until the JVM exits",
  "Lambdas allocate native graphics buffers that JLabel never releases on setText()"
 ],ans:1,
 exp:`Capturing priceLabel captures the dialog's outer this reference. Because MarketDataBus outlives the dialog, failing to call bus.removeTickListener(...) in windowClosed() retains every closed dialog in heap.`},

{id:'swing-d-08',title:`Intermittent ArrayIndexOutOfBoundsException inside BasicTableUI.paint`,
 symptom:`Exception in thread "AWT-EventQueue-0" java.lang.ArrayIndexOutOfBoundsException: Index 42
    at java.util.ArrayList.get(ArrayList.java:427)
    at com.orderdesk.OrderTableModel.getValueAt(OrderTableModel.java:29)
    at javax.swing.plaf.basic.BasicTableUI.paintCell(BasicTableUI.java:2204)`,
 file:`FeedPoller.java`,lang:`java`,code:`new java.util.Timer("price-poller", true).scheduleAtFixedRate(new TimerTask() {
    @Override public void run() {
        model.replaceAll(feedClient.pollLatest()); // look here: mutates TableModel off-EDT
    }
}, 0, 500);`,
 opts:[
  "ArrayList cannot store more than 40 rows inside an AbstractTableModel without LinkedList",
  "BasicTableUI has a known bug when paintCell runs faster than once per 500 milliseconds",
  "java.util.Timer mutates TableModel off-EDT while JTable paints; marshal updates onto EDT",
  "feedClient.pollLatest() must run on AWT-EventQueue-0 so ArrayList indices never drift"
 ],ans:2,
 exp:`java.util.Timer runs on a background thread. Replacing the model's ArrayList off-EDT races directly with JTable painting on AWT-EventQueue-0. Fetch data off-EDT, then apply model.replaceAll(...) via EventQueue.invokeLater or SwingWorker.`},

{id:'swing-d-09',title:`Newly added filter tags stay invisible until the user drags the window border`,
 symptom:`Clicking "+ Add Filter" appends a JLabel to filterBar.
Nothing appears on screen until the user manually resizes the JFrame by 1 pixel.`,
 file:`FilterToolbar.java`,lang:`java`,code:`void addFilterTag(String label) {
    JLabel tag = new JLabel(label);
    filterBar.add(tag);
    filterBar.repaint(); // look here: layout was never invalidated
}`,
 opts:[
  "repaint() skips layout; call filterBar.revalidate() before repaint()",
  "JLabel defaults to setVisible(false) whenever added to a FlowLayout container at runtime",
  "Adding components after pack() is forbidden unless you call frame.dispose() and re-show",
  "EventQueue drops repaint() requests for JLabels that have no explicit Border installed"
 ],ans:0,
 exp:`Dragging the window border triggers layout validation, which is why the tag suddenly appeared. Always call filterBar.revalidate() followed by filterBar.repaint() after mutating a visible container's children.`},

{id:'swing-d-10',title:`Clicking Cancel leaves the database query running for 20 more seconds`,
 symptom:`User clicks Cancel at t=1s; button resets, yet DB monitor shows the query streaming
50,000 more rows for 20 seconds and worker thread stays busy in SwingWorker-pool-1.`,
 file:`HistoryWorker.java`,lang:`java`,code:`@Override protected List<Order> doInBackground() {
    List<Order> out = new ArrayList<>();
    while (cursor.hasNext()) { // look here: never checks isCancelled()
        try { out.add(cursor.nextSlow()); }
        catch (InterruptedException ignored) { } // swallows interrupt!
    }
    return out;
}`,
 opts:[
  "SwingWorker.cancel(true) only cancels tasks that have not yet started executing on the pool",
  "doInBackground() ignores isCancelled() and swallows InterruptedException instead of exiting",
  "ArrayList.add() disables thread interruption until the JVM completes a full garbage collection",
  "Cancel buttons must call Thread.stop() on the SwingWorker pool thread to halt JDBC loops"
 ],ans:1,
 exp:`cancel(true) sets the cancelled flag and interrupts the thread, but the worker must cooperate by checking !isCancelled() in the loop condition and restoring/exiting on InterruptedException (and cancelling the underlying Statement/cursor).`}
];
